import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { EntityManager } from 'typeorm';
import { TenantContextService } from '@hospital/tenant-context';
import { TenantConnectionService } from '../database/tenant-connection.service.js';
import { withAdvisoryLock } from '../database/advisory-lock.util.js';
import { OutboxEvent } from '../outbox/entities/outbox-event.entity.js';
import {
  AccountsService,
  CreatePatientAccountResult,
} from '../accounts/accounts.service.js';
import { PatientNumberGeneratorService } from './patient-number-generator.service.js';
import { Patient } from './entities/patient.entity.js';
import { PatientAddress } from './entities/patient-address.entity.js';
import { PatientKin } from './entities/patient-kin.entity.js';
import {
  PATIENT_CONSENT_TYPES,
  PatientConsent,
} from './entities/patient-consent.entity.js';
import type { PatientConsentType } from './entities/patient-consent.entity.js';
import { CreatePatientDto } from './dto/create-patient.dto.js';
import { UpdatePatientDto } from './dto/update-patient.dto.js';
import {
  PatientConsentDecisionDto,
  UpdatePatientConsentsDto,
} from './dto/patient-consent.dto.js';
import type { ConsentNoticeResponseDto } from './dto/consent-notice-response.dto.js';
import {
  computeConsentNoticeContentHash,
  requireCurrentConsentNotice,
} from './consent-notice.util.js';
import { SearchPatientsDto } from './dto/search-patients.dto.js';
import { CreatePortalInviteDto } from './dto/create-portal-invite.dto.js';
import { CheckDuplicatesDto } from './dto/check-duplicates.dto.js';
import { paginate, PaginatedResponseDto } from '@hospital/pagination';
import { PdfService } from '@hospital/pdf';
import { buildPatientIdLabelDocument } from './patient-id-label-document.js';

@Injectable()
export class PatientsService {
  private readonly logger = new Logger(PatientsService.name);

  constructor(
    private readonly tenantConnection: TenantConnectionService,
    private readonly patientNumberGenerator: PatientNumberGeneratorService,
    private readonly accountsService: AccountsService,
    private readonly pdfService: PdfService,
    @Optional() private readonly tenantContext?: TenantContextService,
  ) {}

  /**
   * Best-effort PHI read-access audit recorded via the existing Audit-kind OutboxEvent contract.
   * Runs on its own transaction so an audit write failure can never abort or poison the read.
   */
  private async recordReadAudit(patientId: string): Promise<void> {
    try {
      await this.tenantConnection.runInTenantSchema(async (manager) => {
        const repo = manager.getRepository(OutboxEvent);
        await repo.save(
          repo.create({
            kind: 'Audit',
            payload: {
              tableName: 'patients',
              recordId: patientId,
              action: 'read',
              changedByAccountId: this.tenantContext?.getAccountId() ?? null,
              correlationId: this.tenantContext?.getCorrelationId() ?? null,
              diff: { accessType: 'read', route: 'GET /patients/:id' },
              occurredAt: new Date().toISOString(),
            },
          }),
        );
      });
    } catch (error) {
      this.logger.warn(
        `Failed to record PHI read audit for patient ${patientId}: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }
  }

  private async findDuplicates(
    manager: EntityManager,
    dto: CheckDuplicatesDto,
  ): Promise<Patient[]> {
    const qb = manager
      .createQueryBuilder(Patient, 'p')
      .where('p.isActive = true');

    if (dto.phoneNumber) {
      qb.andWhere('p.phoneNumber = :phoneNumber', {
        phoneNumber: dto.phoneNumber,
      });
    } else if (dto.firstName && dto.lastName) {
      qb.andWhere(
        'LOWER(p.firstName) = LOWER(:firstName) AND LOWER(p.lastName) = LOWER(:lastName)',
        {
          firstName: dto.firstName,
          lastName: dto.lastName,
        },
      );
      if (dto.dateOfBirth) {
        qb.andWhere('p.dateOfBirth = :dateOfBirth', {
          dateOfBirth: dto.dateOfBirth,
        });
      }
    } else {
      return [];
    }

    return qb.getMany();
  }

  private async requireActivePatient(
    manager: EntityManager,
    id: string,
  ): Promise<Patient> {
    const patient = await manager.findOne(Patient, {
      where: { id, isActive: true },
    });
    if (!patient) {
      throw new NotFoundException(`Patient with ID "${id}" not found`);
    }
    return patient;
  }

  private async readConsents(
    manager: EntityManager,
    patientId: string,
  ): Promise<PatientConsent[]> {
    const rows = await manager
      .getRepository(PatientConsent)
      .find({ where: { patientId } });
    return rows.sort(
      (a, b) =>
        PATIENT_CONSENT_TYPES.indexOf(a.consentType) -
        PATIENT_CONSENT_TYPES.indexOf(b.consentType),
    );
  }

  /**
   * Upserts the current state for each supplied purpose in the caller's transaction. A patient
   * registration can carry all four decisions atomically; later edits go through
   * updateConsents(). Re-granting creates a new grantedAt timestamp, while withdrawing keeps the
   * prior grantedAt and adds withdrawnAt. The audit subscriber records each actual state change.
   *
   * Every supplied decision is attributed to the notice currently in force (version + SHA-256
   * of its text). Rows created before versioned notices keep null notice fields until a new
   * decision is recorded; a re-confirmation under a newer notice refreshes the row's notice
   * reference without moving grantedAt (which remains the timestamp of the current grant).
   * With no notice published, capture fails closed rather than storing an unattributed decision.
   */
  private async saveConsentDecisions(
    manager: EntityManager,
    patientId: string,
    decisions: PatientConsentDecisionDto[],
  ): Promise<void> {
    if (decisions.length === 0) return;

    const seen = new Set<PatientConsentType>();
    for (const decision of decisions) {
      if (seen.has(decision.consentType)) {
        throw new BadRequestException(
          `Duplicate consent decision for "${decision.consentType}"`,
        );
      }
      seen.add(decision.consentType);
    }

    const notice = await requireCurrentConsentNotice(manager);
    const noticeVersion = notice.version;
    const noticeContentHash = computeConsentNoticeContentHash(notice.body);

    const repo = manager.getRepository(PatientConsent);
    const existing = await repo.find({ where: { patientId } });
    const byType = new Map(existing.map((row) => [row.consentType, row]));
    const now = new Date();

    for (const decision of decisions) {
      const current = byType.get(decision.consentType);
      if (!current) {
        await repo.save(
          repo.create({
            patientId,
            consentType: decision.consentType,
            granted: decision.granted,
            grantedAt: decision.granted ? now : null,
            withdrawnAt: null,
            noticeVersion,
            noticeContentHash,
          }),
        );
        continue;
      }

      let changed = false;
      if (decision.granted && !current.granted) {
        current.granted = true;
        current.grantedAt = now;
        current.withdrawnAt = null;
        changed = true;
      } else if (!decision.granted && current.granted) {
        current.granted = false;
        current.withdrawnAt = now;
        changed = true;
      }
      if (
        current.noticeVersion !== noticeVersion ||
        current.noticeContentHash !== noticeContentHash
      ) {
        current.noticeVersion = noticeVersion;
        current.noticeContentHash = noticeContentHash;
        changed = true;
      }
      if (changed) await repo.save(current);
    }
  }

  /** Same identity signature findDuplicates() branches on — used to key the advisory lock below. */
  private duplicateLockKey(dto: CheckDuplicatesDto): string | null {
    if (dto.phoneNumber) {
      return `patient-duplicate:phone:${dto.phoneNumber}`;
    }
    if (dto.firstName && dto.lastName) {
      return `patient-duplicate:name:${dto.firstName.toLowerCase()}:${dto.lastName.toLowerCase()}:${dto.dateOfBirth ?? ''}`;
    }
    return null;
  }

  async checkDuplicates(dto: CheckDuplicatesDto): Promise<Patient[]> {
    return this.tenantConnection.runInTenantSchema((manager) =>
      this.findDuplicates(manager, dto),
    );
  }

  async create(dto: CreatePatientDto): Promise<Patient> {
    const patientNo =
      await this.patientNumberGenerator.generateNextPatientNumber();

    return this.tenantConnection.runInTenantSchema(async (manager) => {
      if (!dto.allowDuplicate) {
        // The advisory lock is what actually closes the race the select-then-insert below would
        // otherwise have: two concurrent requests for the same identity now serialize on the
        // check+insert instead of both observing "no duplicate" and both inserting. A hard unique
        // DB constraint isn't an option here — allowDuplicate is a deliberate, supported override,
        // so uniqueness on (phone) or (name, dob) can't be enforced unconditionally.
        const lockKey = this.duplicateLockKey(dto);
        if (lockKey) {
          await withAdvisoryLock(manager, lockKey);
        }

        const duplicates = await this.findDuplicates(manager, {
          phoneNumber: dto.phoneNumber,
          firstName: dto.firstName,
          lastName: dto.lastName,
          dateOfBirth: dto.dateOfBirth,
        });

        if (duplicates.length > 0) {
          throw new ConflictException({
            message: 'Potential duplicate patient record(s) found',
            duplicates,
          });
        }
      }

      const patient = manager.create(Patient, {
        patientNo,
        firstName: dto.firstName,
        middleName: dto.middleName ?? null,
        lastName: dto.lastName,
        gender: dto.gender,
        dateOfBirth: dto.dateOfBirth ? new Date(dto.dateOfBirth) : null,
        age: dto.age ?? null,
        phoneNumber: dto.phoneNumber ?? null,
        email: dto.email ?? null,
        bloodGroup: dto.bloodGroup ?? null,
        allergies: dto.allergies ?? null,
        governmentIdType: dto.governmentIdType ?? null,
        governmentIdNumber: dto.governmentIdNumber ?? null,
        insuranceProvider: dto.insuranceProvider ?? null,
        insurancePolicyNumber: dto.insurancePolicyNumber ?? null,
        addresses: (dto.addresses ?? []).map((addr) =>
          manager.create(PatientAddress, addr),
        ),
        kins: (dto.kins ?? []).map((kin) => manager.create(PatientKin, kin)),
      });

      const saved = await manager.save(patient);
      await this.saveConsentDecisions(manager, saved.id, dto.consents ?? []);
      return saved;
    });
  }

  async findAll(
    query: SearchPatientsDto,
  ): Promise<PaginatedResponseDto<Patient>> {
    return this.tenantConnection.runInTenantSchema(async (manager) => {
      const qb = manager
        .createQueryBuilder(Patient, 'p')
        .leftJoinAndSelect('p.addresses', 'addresses')
        .leftJoinAndSelect('p.kins', 'kins')
        .where('p.isActive = true');

      if (query.patientNo) {
        qb.andWhere('p.patientNo = :patientNo', { patientNo: query.patientNo });
      }
      if (query.phoneNumber) {
        qb.andWhere('p.phoneNumber LIKE :phone', {
          phone: `%${query.phoneNumber}%`,
        });
      }
      if (query.q) {
        qb.andWhere(
          '(p.firstName ILIKE :q OR p.lastName ILIKE :q OR p.patientNo ILIKE :q OR p.phoneNumber ILIKE :q)',
          { q: `%${query.q}%` },
        );
      }

      qb.orderBy('p.createdAt', 'DESC');

      return paginate(qb, query);
    });
  }

  async findOne(
    id: string,
    options?: { auditRead?: boolean },
  ): Promise<Patient> {
    const patient = await this.tenantConnection.runInTenantSchema(
      async (manager) => {
        const found = await manager.findOne(Patient, {
          where: { id, isActive: true },
          relations: { addresses: true, kins: true },
        });
        if (!found) {
          throw new NotFoundException(`Patient with ID "${id}" not found`);
        }
        return found;
      },
    );

    if (options?.auditRead) {
      await this.recordReadAudit(patient.id);
    }

    return patient;
  }

  async getConsents(patientId: string): Promise<PatientConsent[]> {
    return this.tenantConnection.runInTenantSchema(async (manager) => {
      await this.requireActivePatient(manager, patientId);
      return this.readConsents(manager, patientId);
    });
  }

  /**
   * The notice currently in force, for staff to display when capturing a consent decision.
   * Gated by `patients.read` at the controller, like the consent reads. Never returns future-
   * dated versions; throws 404 when nothing is in force.
   */
  async getCurrentConsentNotice(): Promise<ConsentNoticeResponseDto> {
    return this.tenantConnection.runInTenantSchema(async (manager) => {
      const notice = await requireCurrentConsentNotice(manager);
      const effectiveFrom =
        notice.effectiveFrom instanceof Date
          ? notice.effectiveFrom
          : new Date(notice.effectiveFrom);
      return {
        version: notice.version,
        title: notice.title,
        body: notice.body,
        contentHash: computeConsentNoticeContentHash(notice.body),
        effectiveFrom: effectiveFrom.toISOString(),
      };
    });
  }

  async updateConsents(
    patientId: string,
    dto: UpdatePatientConsentsDto,
  ): Promise<PatientConsent[]> {
    return this.tenantConnection.runInTenantSchema(async (manager) => {
      await this.requireActivePatient(manager, patientId);
      await this.saveConsentDecisions(manager, patientId, dto.consents);
      return this.readConsents(manager, patientId);
    });
  }

  /**
   * Not mirrored to object storage like the Lab/Radiology verified-report PDFs: those are
   * permanent clinical records worth archiving, this is a live, always-regeneratable document —
   * reprinting a lost wristband is just calling this endpoint again.
   */
  async renderIdLabelPdf(id: string): Promise<Buffer> {
    const patient = await this.findOne(id);
    const fullName = [patient.firstName, patient.middleName, patient.lastName]
      .filter(Boolean)
      .join(' ');
    return this.pdfService.render(
      buildPatientIdLabelDocument({
        patientId: patient.id,
        patientNo: patient.patientNo,
        fullName,
        gender: patient.gender,
        dateOfBirth: patient.dateOfBirth
          ? new Date(patient.dateOfBirth).toISOString().slice(0, 10)
          : null,
        bloodGroup: patient.bloodGroup,
      }),
    );
  }

  async update(id: string, dto: UpdatePatientDto): Promise<Patient> {
    await this.findOne(id);

    return this.tenantConnection.runInTenantSchema(async (manager) => {
      const patient = await manager.findOneOrFail(Patient, { where: { id } });

      if (dto.firstName !== undefined) patient.firstName = dto.firstName;
      if (dto.middleName !== undefined) patient.middleName = dto.middleName;
      if (dto.lastName !== undefined) patient.lastName = dto.lastName;
      if (dto.gender !== undefined) patient.gender = dto.gender;
      if (dto.dateOfBirth !== undefined)
        patient.dateOfBirth = dto.dateOfBirth
          ? new Date(dto.dateOfBirth)
          : null;
      if (dto.age !== undefined) patient.age = dto.age;
      if (dto.phoneNumber !== undefined) patient.phoneNumber = dto.phoneNumber;
      if (dto.email !== undefined) patient.email = dto.email;
      if (dto.bloodGroup !== undefined) patient.bloodGroup = dto.bloodGroup;
      if (dto.allergies !== undefined) patient.allergies = dto.allergies;
      if (dto.governmentIdType !== undefined)
        patient.governmentIdType = dto.governmentIdType;
      if (dto.governmentIdNumber !== undefined)
        patient.governmentIdNumber = dto.governmentIdNumber;
      if (dto.insuranceProvider !== undefined)
        patient.insuranceProvider = dto.insuranceProvider;
      if (dto.insurancePolicyNumber !== undefined)
        patient.insurancePolicyNumber = dto.insurancePolicyNumber;

      // Full-replace semantics, matching create(): the client sends the complete list it wants
      // on the record, not a diff. cascade:true on the OneToMany only inserts/updates the array
      // it's given — it doesn't drop rows missing from it — so stale rows are deleted explicitly.
      if (dto.addresses !== undefined) {
        await manager.delete(PatientAddress, { patientId: id });
        patient.addresses = dto.addresses.map((addr) =>
          manager.create(PatientAddress, addr),
        );
      }
      if (dto.kins !== undefined) {
        await manager.delete(PatientKin, { patientId: id });
        patient.kins = dto.kins.map((kin) => manager.create(PatientKin, kin));
      }

      return manager.save(patient);
    });
  }

  /**
   * Front-desk-initiated patient-portal invite, anchored to an existing chart. findOne() (not a
   * raw lookup) both confirms the patient exists and rejects a deactivated one — an inactive
   * patient record shouldn't gain a fresh login path.
   */
  async createPortalInvite(
    id: string,
    dto: CreatePortalInviteDto,
  ): Promise<CreatePatientAccountResult> {
    const patient = await this.findOne(id);
    return this.accountsService.createPatientAccount({
      patientId: patient.id,
      username: dto.username,
      email: dto.email ?? patient.email,
      displayName: `${patient.firstName} ${patient.lastName}`,
    });
  }

  async deactivate(id: string): Promise<void> {
    // save(), not update(): a raw update() broadcasts the plain values object ({ isActive: false })
    // to TypeORM subscribers, not a real Patient instance, so AuditColumnsSubscriber's
    // `instanceof AuditableEntity` check silently fails and updatedBy never gets set (updatedAt
    // still bumps — TypeORM handles @UpdateDateColumn directly in its own SQL generation,
    // independent of subscribers — so the gap is easy to miss without an explicit updatedBy check).
    const patient = await this.findOne(id);
    patient.isActive = false;
    await this.tenantConnection.runInTenantSchema(async (manager) => {
      await manager.save(Patient, patient);
    });
    // Revokes any linked portal login too — a deactivated patient shouldn't keep a working
    // account just because deactivation only ever touched the Patient row.
    await this.accountsService.deactivatePatientAccount(id);
  }
}
