import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { EntityManager } from 'typeorm';
import { TenantConnectionService } from '../database/tenant-connection.service.js';
import { TenantContextService } from '@hospital/tenant-context';
import {
  PaginatedResponseDto,
  PaginationQueryDto,
  paginate,
} from '@hospital/pagination';
import { AuditRecord } from '../audit/entities/audit-record.entity.js';
import {
  DATA_SUBJECT_REQUEST_STATUSES,
  DATA_SUBJECT_REQUEST_TYPES,
  DataSubjectRequest,
  type DataSubjectRequestStatus,
  type DataSubjectRequestType,
} from './entities/data-subject-request.entity.js';
import {
  GRIEVANCE_STATUSES,
  Grievance,
  type GrievanceStatus,
} from './entities/grievance.entity.js';

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const DSR_TERMINAL_STATUSES: readonly DataSubjectRequestStatus[] = [
  'Completed',
  'Rejected',
];
const DSR_TRANSITIONS: Record<
  DataSubjectRequestStatus,
  readonly DataSubjectRequestStatus[]
> = {
  Open: ['InProgress', 'Completed', 'Rejected'],
  InProgress: ['Completed', 'Rejected'],
  Completed: [],
  Rejected: [],
};

const GRIEVANCE_TERMINAL_STATUSES: readonly GrievanceStatus[] = [
  'Resolved',
  'Rejected',
];
const GRIEVANCE_TRANSITIONS: Record<
  GrievanceStatus,
  readonly GrievanceStatus[]
> = {
  Open: ['InProgress', 'Resolved', 'Rejected'],
  InProgress: ['Resolved', 'Rejected'],
  Resolved: [],
  Rejected: [],
};

export interface CreateDataSubjectRequestInput {
  patientId: string;
  requestType: DataSubjectRequestType;
  requesterName: string;
  requesterRelationship?: string;
  requesterContact?: string;
  description: string;
}

export interface UpdateDataSubjectRequestInput {
  status?: DataSubjectRequestStatus;
  resolution?: string;
}

export interface ListDataSubjectRequestsQuery extends PaginationQueryDto {
  patientId?: string;
  requestType?: DataSubjectRequestType;
  status?: DataSubjectRequestStatus;
}

export interface CreateGrievanceInput {
  patientId: string;
  subject: string;
  description: string;
  requesterName: string;
  requesterRelationship?: string;
  requesterContact?: string;
}

export interface UpdateGrievanceInput {
  status?: GrievanceStatus;
  resolution?: string;
}

export interface ListGrievancesQuery extends PaginationQueryDto {
  patientId?: string;
  status?: GrievanceStatus;
}

/**
 * DPDP Act 2023 data-principal rights and grievance intake (Phase 8.5), staff-mediated.
 *
 * Two tenant-scoped, never-deleted record types linked to a patient:
 *  - `data_subject_requests`: access/correction requests with lifecycle
 *    Open -> InProgress -> Completed/Rejected (or direct Open -> terminal);
 *  - `grievances`: grievances with lifecycle Open -> InProgress -> Resolved/Rejected.
 *
 * Every write runs inside `runInTenantSchema()` so a tenant can only see and act on its own
 * patients' records; the patient must exist in the current tenant schema (and not be
 * soft-deleted). Actor fields derive from the authenticated principal (Development-Standards.md
 * §25): `resolvedBy` is never client-supplied, and `createdBy`/`updatedBy` come from the audit
 * columns subscriber.
 *
 * Audit trail: both entities extend `AuditableEntity`, so the generic `AuditSubscriber` emits
 * create/update events (with diffs, actor, correlationId) to the tenant audit trail. Additionally,
 * completing a `Correction` data-subject request writes an explicit `audit_records` marker on the
 * patient (`tableName = 'patients'`, `recordId = patientId`, diff field `dpdpRequestId`), making
 * the correction audit-visible as DPDP-driven. That marker is additive only: ordinary patient
 * CRUD endpoints and their semantics are unchanged, and the correction itself is still applied
 * through the normal patient update path.
 *
 * No erasure/anonymisation and no delete operation exists: rows are evidence and are never
 * removed through the API; the patient foreign key is `ON DELETE RESTRICT` so the records cannot
 * be cascade-deleted either.
 */
@Injectable()
export class PrivacyService {
  constructor(
    private readonly tenantConnection: TenantConnectionService,
    private readonly tenantContext: TenantContextService,
  ) {}

  async createDataSubjectRequest(
    input: CreateDataSubjectRequestInput,
  ): Promise<DataSubjectRequest> {
    const patientId = this.requireUuid(input.patientId, 'patientId');
    if (!DATA_SUBJECT_REQUEST_TYPES.includes(input.requestType)) {
      throw new BadRequestException(
        `requestType must be one of: ${DATA_SUBJECT_REQUEST_TYPES.join(', ')}`,
      );
    }
    const requesterName = this.requireTrimmed(input.requesterName, 'requesterName', 150);
    const requesterRelationship = this.optionalTrimmed(
      input.requesterRelationship,
      'requesterRelationship',
      50,
    );
    const requesterContact = this.optionalTrimmed(
      input.requesterContact,
      'requesterContact',
      150,
    );
    const description = this.requireTrimmed(input.description, 'description');

    return this.tenantConnection.runInTenantSchema(async (manager) => {
      await this.requirePatient(manager, patientId);
      const repository = manager.getRepository(DataSubjectRequest);
      return repository.save(
        repository.create({
          patientId,
          requestType: input.requestType,
          status: 'Open',
          requesterName,
          requesterRelationship,
          requesterContact,
          description,
          resolution: null,
          resolvedBy: null,
          resolvedAt: null,
        }),
      );
    });
  }

  async listDataSubjectRequests(
    query: ListDataSubjectRequestsQuery = {},
  ): Promise<PaginatedResponseDto<DataSubjectRequest>> {
    if (query.patientId !== undefined) this.requireUuid(query.patientId, 'patientId');
    if (
      query.requestType !== undefined &&
      !DATA_SUBJECT_REQUEST_TYPES.includes(query.requestType)
    ) {
      throw new BadRequestException(
        `requestType must be one of: ${DATA_SUBJECT_REQUEST_TYPES.join(', ')}`,
      );
    }
    if (
      query.status !== undefined &&
      !DATA_SUBJECT_REQUEST_STATUSES.includes(query.status)
    ) {
      throw new BadRequestException(
        `status must be one of: ${DATA_SUBJECT_REQUEST_STATUSES.join(', ')}`,
      );
    }
    return this.tenantConnection.runInTenantSchema((manager) => {
      const qb = manager
        .getRepository(DataSubjectRequest)
        .createQueryBuilder('request');
      if (query.patientId) {
        qb.andWhere('request.patientId = :patientId', {
          patientId: query.patientId,
        });
      }
      if (query.requestType) {
        qb.andWhere('request.requestType = :requestType', {
          requestType: query.requestType,
        });
      }
      if (query.status) {
        qb.andWhere('request.status = :status', { status: query.status });
      }
      qb.orderBy('request.createdAt', 'DESC').addOrderBy('request.id', 'DESC');
      return paginate(qb, query);
    });
  }

  async getDataSubjectRequest(id: string): Promise<DataSubjectRequest> {
    const validId = this.requireUuid(id, 'id');
    return this.tenantConnection.runInTenantSchema(async (manager) => {
      const request = await manager
        .getRepository(DataSubjectRequest)
        .findOne({ where: { id: validId } });
      if (!request) {
        throw new NotFoundException(`Data subject request ${validId} not found`);
      }
      return request;
    });
  }

  async updateDataSubjectRequest(
    id: string,
    input: UpdateDataSubjectRequestInput,
    actorFallback?: string,
  ): Promise<DataSubjectRequest> {
    const validId = this.requireUuid(id, 'id');
    this.validateUpdateShape(input, DATA_SUBJECT_REQUEST_STATUSES);
    return this.tenantConnection.runInTenantSchema(async (manager) => {
      const repository = manager.getRepository(DataSubjectRequest);
      const request = await repository.findOne({
        where: { id: validId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!request) {
        throw new NotFoundException(`Data subject request ${validId} not found`);
      }
      const plan = this.planTransition(
        'Data subject request',
        validId,
        request.status,
        input,
        DSR_TERMINAL_STATUSES,
        DSR_TRANSITIONS,
      );
      const isTerminal = DSR_TERMINAL_STATUSES.includes(plan.target);
      if (isTerminal) {
        const actor = this.resolveActor(actorFallback);
        request.status = plan.target;
        request.resolution = plan.resolution;
        request.resolvedBy = actor;
        request.resolvedAt = new Date();
        const saved = await repository.save(request);
        if (
          saved.requestType === 'Correction' &&
          saved.status === 'Completed'
        ) {
          await this.writeCorrectionMarker(manager, saved, actor);
        }
        return saved;
      }
      request.status = plan.target;
      return repository.save(request);
    });
  }

  async createGrievance(input: CreateGrievanceInput): Promise<Grievance> {
    const patientId = this.requireUuid(input.patientId, 'patientId');
    const subject = this.requireTrimmed(input.subject, 'subject', 200);
    const description = this.requireTrimmed(input.description, 'description');
    const requesterName = this.requireTrimmed(input.requesterName, 'requesterName', 150);
    const requesterRelationship = this.optionalTrimmed(
      input.requesterRelationship,
      'requesterRelationship',
      50,
    );
    const requesterContact = this.optionalTrimmed(
      input.requesterContact,
      'requesterContact',
      150,
    );

    return this.tenantConnection.runInTenantSchema(async (manager) => {
      await this.requirePatient(manager, patientId);
      const repository = manager.getRepository(Grievance);
      return repository.save(
        repository.create({
          patientId,
          subject,
          description,
          status: 'Open',
          requesterName,
          requesterRelationship,
          requesterContact,
          resolution: null,
          resolvedBy: null,
          resolvedAt: null,
        }),
      );
    });
  }

  async listGrievances(
    query: ListGrievancesQuery = {},
  ): Promise<PaginatedResponseDto<Grievance>> {
    if (query.patientId !== undefined) this.requireUuid(query.patientId, 'patientId');
    if (query.status !== undefined && !GRIEVANCE_STATUSES.includes(query.status)) {
      throw new BadRequestException(
        `status must be one of: ${GRIEVANCE_STATUSES.join(', ')}`,
      );
    }
    return this.tenantConnection.runInTenantSchema((manager) => {
      const qb = manager.getRepository(Grievance).createQueryBuilder('grievance');
      if (query.patientId) {
        qb.andWhere('grievance.patientId = :patientId', {
          patientId: query.patientId,
        });
      }
      if (query.status) {
        qb.andWhere('grievance.status = :status', { status: query.status });
      }
      qb.orderBy('grievance.createdAt', 'DESC').addOrderBy('grievance.id', 'DESC');
      return paginate(qb, query);
    });
  }

  async getGrievance(id: string): Promise<Grievance> {
    const validId = this.requireUuid(id, 'id');
    return this.tenantConnection.runInTenantSchema(async (manager) => {
      const grievance = await manager
        .getRepository(Grievance)
        .findOne({ where: { id: validId } });
      if (!grievance) {
        throw new NotFoundException(`Grievance ${validId} not found`);
      }
      return grievance;
    });
  }

  async updateGrievance(
    id: string,
    input: UpdateGrievanceInput,
    actorFallback?: string,
  ): Promise<Grievance> {
    const validId = this.requireUuid(id, 'id');
    this.validateUpdateShape(input, GRIEVANCE_STATUSES);
    return this.tenantConnection.runInTenantSchema(async (manager) => {
      const repository = manager.getRepository(Grievance);
      const grievance = await repository.findOne({
        where: { id: validId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!grievance) {
        throw new NotFoundException(`Grievance ${validId} not found`);
      }
      const plan = this.planTransition(
        'Grievance',
        validId,
        grievance.status,
        input,
        GRIEVANCE_TERMINAL_STATUSES,
        GRIEVANCE_TRANSITIONS,
      );
      if (GRIEVANCE_TERMINAL_STATUSES.includes(plan.target)) {
        grievance.status = plan.target;
        grievance.resolution = plan.resolution;
        grievance.resolvedBy = this.resolveActor(actorFallback);
        grievance.resolvedAt = new Date();
        return repository.save(grievance);
      }
      grievance.status = plan.target;
      return repository.save(grievance);
    });
  }

  /**
   * Shared lifecycle rules: terminal records are immutable; only forward transitions are allowed;
   * a non-blank resolution is required exactly when entering a terminal state, and rejected when
   * not. Returns the planned status and (for terminal targets) the trimmed resolution.
   */
  private planTransition<S extends string>(
    label: string,
    id: string,
    current: S,
    input: { status?: S; resolution?: string },
    terminal: readonly S[],
    transitions: Record<string, readonly S[]>,
  ): { target: S; resolution: string | null } {
    if (terminal.includes(current)) {
      throw new ConflictException(`${label} ${id} is already ${current} and cannot be modified`);
    }
    const rawStatus = input.status;
    const rawResolution = input.resolution;
    if (rawStatus === undefined && rawResolution === undefined) {
      throw new BadRequestException('At least one of status or resolution is required');
    }
    if (rawStatus === undefined) {
      throw new BadRequestException(
        'resolution can only be provided when moving to a terminal status',
      );
    }
    if (rawResolution !== undefined) {
      if (typeof rawResolution !== 'string' || rawResolution.trim().length === 0) {
        throw new BadRequestException('resolution cannot be blank');
      }
    }
    if (rawStatus === current) {
      throw new ConflictException(`${label} ${id} is already ${current}`);
    }
    const allowed = transitions[current] ?? [];
    if (!allowed.includes(rawStatus)) {
      throw new ConflictException(
        `${label} ${id} cannot move from ${current} to ${rawStatus}`,
      );
    }
    if (terminal.includes(rawStatus)) {
      if (rawResolution === undefined) {
        throw new BadRequestException(
          `resolution is required when moving to ${rawStatus}`,
        );
      }
      return { target: rawStatus, resolution: rawResolution.trim() };
    }
    if (rawResolution !== undefined) {
      throw new BadRequestException(
        'resolution can only be provided when moving to a terminal status',
      );
    }
    return { target: rawStatus, resolution: null };
  }

  private validateUpdateShape<S extends string>(
    input: { status?: S; resolution?: string },
    statuses: readonly S[],
  ): void {
    if (input.status === undefined && input.resolution === undefined) {
      throw new BadRequestException('At least one of status or resolution is required');
    }
    if (input.status !== undefined && !statuses.includes(input.status)) {
      throw new BadRequestException(
        `status must be one of: ${statuses.join(', ')}`,
      );
    }
    if (
      input.resolution !== undefined &&
      (typeof input.resolution !== 'string' || input.resolution.trim().length === 0)
    ) {
      throw new BadRequestException('resolution cannot be blank');
    }
  }

  /**
   * Audit-visible DPDP-request marker on the patient record. Written in the same transaction as
   * the Correction request's completion; it is an additive audit marker only, never a patient
   * field/CRUD change. `changedByAccountId` is the staff actor who completed the request.
   */
  private async writeCorrectionMarker(
    manager: EntityManager,
    request: DataSubjectRequest,
    actor: string,
  ): Promise<void> {
    const repository = manager.getRepository(AuditRecord);
    await repository.save(
      repository.create({
        tableName: 'patients',
        recordId: request.patientId,
        action: 'update',
        changedByAccountId: actor,
        correlationId: this.tenantContext.getCorrelationId() ?? null,
        diff: [
          { field: 'dpdpRequestId', before: null, after: request.id },
          { field: 'dpdpRequestType', before: null, after: request.requestType },
        ],
        occurredAt: new Date(),
      }),
    );
  }

  private resolveActor(fallback?: string): string {
    const actor = this.tenantContext.getAccountId() ?? fallback;
    if (typeof actor !== 'string' || actor.trim().length === 0) {
      throw new BadRequestException(
        'An authenticated actor is required to resolve a request',
      );
    }
    return actor;
  }

  private requireUuid(value: unknown, field: string): string {
    if (typeof value !== 'string' || !UUID_PATTERN.test(value)) {
      throw new BadRequestException(`${field} must be a valid UUID`);
    }
    return value;
  }

  private requireTrimmed(value: unknown, field: string, maxLength?: number): string {
    if (typeof value !== 'string' || value.trim().length === 0) {
      throw new BadRequestException(`${field} is required`);
    }
    const trimmed = value.trim();
    if (maxLength !== undefined && trimmed.length > maxLength) {
      throw new BadRequestException(
        `${field} must be at most ${maxLength} characters`,
      );
    }
    return trimmed;
  }

  private optionalTrimmed(
    value: unknown,
    field: string,
    maxLength: number,
  ): string | null {
    if (value === undefined || value === null) return null;
    if (typeof value !== 'string') {
      throw new BadRequestException(`${field} must be a string`);
    }
    const trimmed = value.trim();
    if (trimmed.length === 0) return null;
    if (trimmed.length > maxLength) {
      throw new BadRequestException(
        `${field} must be at most ${maxLength} characters`,
      );
    }
    return trimmed;
  }

  /** The patient must exist in this tenant schema and must not be soft-deleted. */
  private async requirePatient(
    manager: EntityManager,
    patientId: string,
  ): Promise<void> {
    const patient = await manager.query(
      `SELECT id FROM patients WHERE id = $1 AND "deletedAt" IS NULL`,
      [patientId],
    );
    if (patient.length === 0) {
      throw new NotFoundException(`Patient ${patientId} not found`);
    }
  }
}
