import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { DataSource } from 'typeorm';
import { TenantContextService } from '@hospital/tenant-context';
import {
  AUDIT_EVENT_PUBLISHER,
  AuditEvent,
  AuditEventPublisher,
} from '@hospital/audit-emitter';
import { PrivacyModule } from './privacy.module.js';
import { PrivacyService } from './privacy.service.js';
import { AuditModule } from '../audit/audit.module.js';
import { AuditRecord } from '../audit/entities/audit-record.entity.js';
import {
  setupTenantTestContext,
  teardownTenantTestContext,
  TenantTestContext,
} from '../testing/tenant-test-context.js';

const ACTOR = 'privacy-service-actor';
const CORRELATION_ID = 'privacy-service-test';

describe('PrivacyService (integration)', () => {
  let ctx: TenantTestContext;
  let moduleRef: TestingModule;
  let service: PrivacyService;
  const published: AuditEvent[] = [];
  let patientCounter = 0;

  const withActor = <T>(
    work: () => Promise<T>,
    accountId: string | undefined = ACTOR,
    tenant: TenantTestContext = ctx,
  ): Promise<T> =>
    tenant.tenantContext.run(
      { tenantId: tenant.tenantId, accountId, correlationId: CORRELATION_ID },
      work,
    );

  const withTenant = <T>(
    work: () => Promise<T>,
    tenant: TenantTestContext = ctx,
  ): Promise<T> =>
    tenant.tenantContext.run(
      { tenantId: tenant.tenantId, correlationId: CORRELATION_ID },
      work,
    );

  async function createPatient(
    tenant: TenantTestContext = ctx,
  ): Promise<string> {
    patientCounter += 1;
    const rows: { id: string }[] = await tenant.tenantContext.run(
      { tenantId: tenant.tenantId, correlationId: CORRELATION_ID },
      () =>
        tenant.tenantConnection.runInTenantSchema((manager) =>
          manager.query(
            `INSERT INTO patients ("patientNo", "firstName", "lastName", gender, "phoneNumber")
             VALUES ($1, 'Privacy', 'Patient', 'Female', '9000000001')
             RETURNING id`,
            [`PRIV-${String(patientCounter).padStart(4, '0')}`],
          ),
        ),
    );
    return rows[0].id;
  }

  function auditRecords(
    patientId: string,
    tenant: TenantTestContext = ctx,
  ): Promise<AuditRecord[]> {
    return tenant.tenantContext.run(
      { tenantId: tenant.tenantId, correlationId: CORRELATION_ID },
      () =>
        tenant.tenantConnection.runInTenantSchema((manager) =>
          manager.getRepository(AuditRecord).find({
            where: { tableName: 'patients', recordId: patientId },
            order: { occurredAt: 'ASC' },
          }),
        ),
    );
  }

  beforeAll(async () => {
    ctx = await setupTenantTestContext({ namePrefix: 'privacy_service' });
    const testPublisher: AuditEventPublisher = {
      publish: async (event) => {
        published.push(event);
      },
    };
    moduleRef = await Test.createTestingModule({
      imports: [PrivacyModule, AuditModule],
    })
      .overrideProvider(AUDIT_EVENT_PUBLISHER)
      .useValue(testPublisher)
      .overrideProvider(DataSource)
      .useValue(ctx.dataSource)
      .overrideProvider(TenantContextService)
      .useValue(ctx.tenantContext)
      .compile();
    await moduleRef.init();
    service = moduleRef.get(PrivacyService);
  }, 120000);

  afterAll(async () => {
    await moduleRef.close();
    await teardownTenantTestContext(ctx);
  }, 120000);

  describe('data-subject request lifecycle, validation, and audit trail', () => {
    it('creates a tenant-linked Access request in Open state with trimmed requester fields and a create audit event', async () => {
      const patientId = await createPatient();
      const request = await withActor(() =>
        service.createDataSubjectRequest({
          patientId,
          requestType: 'Access',
          requesterName: '  Asha Rao ',
          requesterRelationship: ' Self ',
          requesterContact: ' 9999999999 ',
          description: '  Copy of records requested  ',
        }),
      );

      expect(request.patientId).toBe(patientId);
      expect(request.requestType).toBe('Access');
      expect(request.status).toBe('Open');
      expect(request.requesterName).toBe('Asha Rao');
      expect(request.requesterRelationship).toBe('Self');
      expect(request.requesterContact).toBe('9999999999');
      expect(request.description).toBe('Copy of records requested');
      expect(request.resolution).toBeNull();
      expect(request.resolvedBy).toBeNull();
      expect(request.resolvedAt).toBeNull();
      expect(request.createdBy).toBe(ACTOR);
      expect(request.updatedBy).toBe(ACTOR);

      const events = published.filter(
        (event) =>
          event.tableName === 'data_subject_requests' &&
          event.recordId === request.id,
      );
      expect(events).toHaveLength(1);
      expect(events[0]).toMatchObject({
        action: 'create',
        changedByAccountId: ACTOR,
        correlationId: CORRELATION_ID,
      });
      expect(events[0].diff).toEqual(
        expect.arrayContaining([
          { field: 'patientId', before: null, after: patientId },
          { field: 'requestType', before: null, after: 'Access' },
          { field: 'status', before: null, after: 'Open' },
        ]),
      );
    });

    it('normalizes empty optional fields to null and forces Open on create', async () => {
      const patientId = await createPatient();
      const request = await withActor(() =>
        service.createDataSubjectRequest({
          patientId,
          requestType: 'Correction',
          requesterName: 'Ravi',
          requesterRelationship: '   ',
          requesterContact: '',
          description: 'Fix spelling of my surname',
        }),
      );
      expect(request.requesterRelationship).toBeNull();
      expect(request.requesterContact).toBeNull();
      expect(request.status).toBe('Open');
      expect(request.requestType).toBe('Correction');
    });

    it('walks Open -> InProgress -> Completed, captures the authenticated resolving actor and timestamps, and audits each change', async () => {
      const patientId = await createPatient();
      const created = await withActor(() =>
        service.createDataSubjectRequest({
          patientId,
          requestType: 'Access',
          requesterName: 'Asha Rao',
          description: 'Requesting a copy of my records',
        }),
      );

      const inProgress = await withActor(() =>
        service.updateDataSubjectRequest(created.id, { status: 'InProgress' }),
      );
      expect(inProgress.status).toBe('InProgress');
      expect(inProgress.resolution).toBeNull();
      expect(inProgress.resolvedBy).toBeNull();
      expect(inProgress.resolvedAt).toBeNull();

      const completed = await withActor(() =>
        service.updateDataSubjectRequest(
          created.id,
          { status: 'Completed', resolution: '  Records copy provided  ' },
          'caller-supplied-fallback',
        ),
      );
      expect(completed.status).toBe('Completed');
      expect(completed.resolution).toBe('Records copy provided');
      expect(completed.resolvedBy).toBe(ACTOR);
      expect(completed.resolvedAt).toBeInstanceOf(Date);
      expect(completed.updatedBy).toBe(ACTOR);

      const events = published.filter(
        (event) =>
          event.tableName === 'data_subject_requests' &&
          event.recordId === created.id,
      );
      expect(events.filter((event) => event.action === 'update')).toHaveLength(2);
      const completedEvent = events.find(
        (event) => event.action === 'update' && event.diff.some((d) => d.field === 'resolution'),
      );
      expect(completedEvent?.changedByAccountId).toBe(ACTOR);
      expect(completedEvent?.diff).toEqual(
        expect.arrayContaining([
          { field: 'status', before: 'InProgress', after: 'Completed' },
          { field: 'resolution', before: null, after: 'Records copy provided' },
          { field: 'resolvedBy', before: null, after: ACTOR },
        ]),
      );
      // Access completion must not write a patient-table DPDP correction marker.
      expect(await auditRecords(patientId)).toEqual([]);
    });

    it('allows direct Open -> Rejected / Open -> Completed transitions but requires a non-blank resolution', async () => {
      const patientId = await createPatient();
      const toReject = await withActor(() =>
        service.createDataSubjectRequest({
          patientId,
          requestType: 'Correction',
          requesterName: 'Asha Rao',
          description: 'Correction request that will be rejected',
        }),
      );
      await expect(
        withActor(() =>
          service.updateDataSubjectRequest(toReject.id, { status: 'Rejected' }),
        ),
      ).rejects.toThrow(BadRequestException);
      await expect(
        withActor(() =>
          service.updateDataSubjectRequest(toReject.id, {
            status: 'Rejected',
            resolution: '   ',
          }),
        ),
      ).rejects.toThrow(BadRequestException);

      const rejected = await withActor(() =>
        service.updateDataSubjectRequest(toReject.id, {
          status: 'Rejected',
          resolution: 'Requested change not supported by source documents',
        }),
      );
      expect(rejected.status).toBe('Rejected');
      expect(rejected.resolvedBy).toBe(ACTOR);
      expect(rejected.resolvedAt).toBeInstanceOf(Date);
      // A rejected correction did not change patient data, so no patient marker is written.
      expect(await auditRecords(patientId)).toEqual([]);

      const directComplete = await withActor(() =>
        service.createDataSubjectRequest({
          patientId,
          requestType: 'Access',
          requesterName: 'Asha Rao',
          description: 'Direct completion',
        }),
      );
      const completed = await withActor(() =>
        service.updateDataSubjectRequest(directComplete.id, {
          status: 'Completed',
          resolution: 'Provided at front desk',
        }),
      );
      expect(completed.status).toBe('Completed');
    });

    it('rejects invalid transitions, backward moves, same-state moves, resolution-only updates, and any change to terminal records', async () => {
      const patientId = await createPatient();
      const created = await withActor(() =>
        service.createDataSubjectRequest({
          patientId,
          requestType: 'Access',
          requesterName: 'Asha Rao',
          description: 'Lifecycle validation',
        }),
      );

      await expect(
        withActor(() =>
          service.updateDataSubjectRequest(created.id, { status: 'Open' }),
        ),
      ).rejects.toThrow(ConflictException);
      await expect(
        withActor(() =>
          service.updateDataSubjectRequest(created.id, {
            status: 'InProgress',
            resolution: 'not allowed yet',
          }),
        ),
      ).rejects.toThrow(BadRequestException);
      await expect(
        withActor(() =>
          service.updateDataSubjectRequest(created.id, {
            resolution: 'resolution without status',
          }),
        ),
      ).rejects.toThrow(BadRequestException);
      await expect(
        withActor(() => service.updateDataSubjectRequest(created.id, {})),
      ).rejects.toThrow(BadRequestException);

      await withActor(() =>
        service.updateDataSubjectRequest(created.id, { status: 'InProgress' }),
      );
      await expect(
        withActor(() =>
          service.updateDataSubjectRequest(created.id, { status: 'InProgress' }),
        ),
      ).rejects.toThrow(ConflictException);
      await expect(
        withActor(() =>
          service.updateDataSubjectRequest(created.id, { status: 'Open' }),
        ),
      ).rejects.toThrow(ConflictException);

      const completed = await withActor(() =>
        service.updateDataSubjectRequest(created.id, {
          status: 'Completed',
          resolution: 'Done',
        }),
      );
      await expect(
        withActor(() =>
          service.updateDataSubjectRequest(completed.id, {
            status: 'Completed',
            resolution: 'Edited',
          }),
        ),
      ).rejects.toThrow(ConflictException);
      await expect(
        withActor(() =>
          service.updateDataSubjectRequest(completed.id, {
            status: 'Rejected',
            resolution: 'Changed mind',
          }),
        ),
      ).rejects.toThrow(ConflictException);
      await expect(
        withActor(() =>
          service.updateDataSubjectRequest(completed.id, {
            resolution: 'resolution-only on terminal',
          }),
        ),
      ).rejects.toThrow(ConflictException);

      const persisted = await withActor(() =>
        service.getDataSubjectRequest(created.id),
      );
      expect(persisted.status).toBe('Completed');
      expect(persisted.resolution).toBe('Done');
    });

    it('rejects invalid create inputs and unknown/soft-deleted patients', async () => {
      const patientId = await createPatient();
      await expect(
        withActor(() =>
          service.createDataSubjectRequest({
            patientId,
            requestType: 'Access',
            requesterName: '   ',
            description: 'Valid description',
          }),
        ),
      ).rejects.toThrow(BadRequestException);
      await expect(
        withActor(() =>
          service.createDataSubjectRequest({
            patientId,
            requestType: 'Access',
            requesterName: 'Asha',
            description: '   ',
          }),
        ),
      ).rejects.toThrow(BadRequestException);
      await expect(
        withActor(() =>
          service.createDataSubjectRequest({
            patientId,
            requestType: 'Erasure' as never,
            requesterName: 'Asha',
            description: 'No such type',
          }),
        ),
      ).rejects.toThrow(BadRequestException);
      await expect(
        withActor(() =>
          service.createDataSubjectRequest({
            patientId: 'not-a-uuid',
            requestType: 'Access',
            requesterName: 'Asha',
            description: 'Bad patient id',
          }),
        ),
      ).rejects.toThrow(BadRequestException);
      await expect(
        withActor(() =>
          service.createDataSubjectRequest({
            patientId,
            requestType: 'Access',
            requesterName: 'A'.repeat(151),
            description: 'Too long requester name',
          }),
        ),
      ).rejects.toThrow(BadRequestException);
      await expect(
        withActor(() =>
          service.createDataSubjectRequest({
            patientId: '00000000-0000-4000-8000-000000000404',
            requestType: 'Access',
            requesterName: 'Asha',
            description: 'Unknown patient',
          }),
        ),
      ).rejects.toThrow(NotFoundException);

      const deletedPatientId = await createPatient();
      await withActor(() =>
        ctx.tenantConnection.runInTenantSchema((manager) =>
          manager.query(
            `UPDATE patients SET "deletedAt" = now() WHERE id = $1`,
            [deletedPatientId],
          ),
        ),
      );
      await expect(
        withActor(() =>
          service.createDataSubjectRequest({
            patientId: deletedPatientId,
            requestType: 'Correction',
            requesterName: 'Asha',
            description: 'Soft-deleted patient is not linkable',
          }),
        ),
      ).rejects.toThrow(NotFoundException);
    });

    it('requires an authenticated resolving actor and leaves the record unchanged when none is supplied', async () => {
      const patientId = await createPatient();
      const created = await withActor(() =>
        service.createDataSubjectRequest({
          patientId,
          requestType: 'Access',
          requesterName: 'Asha',
          description: 'Actor requirement',
        }),
      );
      await expect(
        withTenant(() =>
          service.updateDataSubjectRequest(created.id, {
            status: 'Completed',
            resolution: 'No actor',
          }),
        ),
      ).rejects.toThrow(BadRequestException);
      const persisted = await withActor(() =>
        service.getDataSubjectRequest(created.id),
      );
      expect(persisted.status).toBe('Open');
      expect(persisted.resolution).toBeNull();
      expect(persisted.resolvedAt).toBeNull();
    });

    it('returns 404/BadRequest for unknown or malformed ids on get/update', async () => {
      await expect(
        withActor(() =>
          service.getDataSubjectRequest('00000000-0000-4000-8000-000000000404'),
        ),
      ).rejects.toThrow(NotFoundException);
      await expect(
        withActor(() => service.getDataSubjectRequest('not-a-uuid')),
      ).rejects.toThrow(BadRequestException);
      await expect(
        withActor(() =>
          service.updateDataSubjectRequest(
            '00000000-0000-4000-8000-000000000404',
            { status: 'InProgress' },
          ),
        ),
      ).rejects.toThrow(NotFoundException);
      await expect(
        withActor(() =>
          service.updateDataSubjectRequest('not-a-uuid', {
            status: 'InProgress',
          }),
        ),
      ).rejects.toThrow(BadRequestException);
      await expect(
        withActor(() =>
          service.updateDataSubjectRequest(
            '00000000-0000-4000-8000-000000000404',
            { status: 'Bogus' as never },
          ),
        ),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('DPDP correction marker and patient linkage', () => {
    it('writes an explicit patients audit marker linking a completed Correction request, without touching the patient record', async () => {
      const patientId = await createPatient();
      const request = await withActor(() =>
        service.createDataSubjectRequest({
          patientId,
          requestType: 'Correction',
          requesterName: 'Asha Rao',
          description: 'Correct phone number',
        }),
      );

      const completed = await withActor(() =>
        service.updateDataSubjectRequest(request.id, {
          status: 'Completed',
          resolution: 'Phone number corrected through patient update',
        }),
      );
      expect(completed.requestType).toBe('Correction');

      const markers = await auditRecords(patientId);
      expect(markers).toHaveLength(1);
      expect(markers[0].tableName).toBe('patients');
      expect(markers[0].recordId).toBe(patientId);
      expect(markers[0].action).toBe('update');
      expect(markers[0].changedByAccountId).toBe(ACTOR);
      expect(markers[0].correlationId).toBe(CORRELATION_ID);
      expect(markers[0].diff).toEqual([
        { field: 'dpdpRequestId', before: null, after: request.id },
        { field: 'dpdpRequestType', before: null, after: 'Correction' },
      ]);

      // The marker is additive: the patient row itself is untouched.
      const patientRows = await withActor(() =>
        ctx.tenantConnection.runInTenantSchema((manager) =>
          manager.query(
            `SELECT "firstName", "lastName", "phoneNumber", "deletedAt" FROM patients WHERE id = $1`,
            [patientId],
          ),
        ),
      );
      expect(patientRows).toEqual([
        {
          firstName: 'Privacy',
          lastName: 'Patient',
          phoneNumber: '9000000001',
          deletedAt: null,
        },
      ]);
    });

    it('prevents hard-deleting a patient that has privacy records (FK RESTRICT) so evidence is not cascaded away', async () => {
      const patientId = await createPatient();
      await withActor(() =>
        service.createDataSubjectRequest({
          patientId,
          requestType: 'Access',
          requesterName: 'Asha',
          description: 'Linked record blocks patient hard delete',
        }),
      );
      await expect(
        withActor(() =>
          ctx.tenantConnection.runInTenantSchema((manager) =>
            manager.query(`DELETE FROM patients WHERE id = $1`, [patientId]),
          ),
        ),
      ).rejects.toThrow(/FK_data_subject_requests_patient|violates foreign key/);
    });
  });

  describe('grievance lifecycle, validation, and audit trail', () => {
    it('creates a patient-linked grievance, walks Open -> InProgress -> Resolved, and audits each change', async () => {
      const patientId = await createPatient();
      const grievance = await withActor(() =>
        service.createGrievance({
          patientId,
          subject: '  Billing desk behaviour  ',
          description: '  Staff refused to explain a charge  ',
          requesterName: ' Ravi Kumar ',
          requesterContact: ' 8888888888 ',
        }),
      );
      expect(grievance.patientId).toBe(patientId);
      expect(grievance.subject).toBe('Billing desk behaviour');
      expect(grievance.description).toBe('Staff refused to explain a charge');
      expect(grievance.requesterName).toBe('Ravi Kumar');
      expect(grievance.requesterContact).toBe('8888888888');
      expect(grievance.requesterRelationship).toBeNull();
      expect(grievance.status).toBe('Open');
      expect(grievance.resolution).toBeNull();
      expect(grievance.resolvedBy).toBeNull();
      expect(grievance.resolvedAt).toBeNull();
      expect(grievance.createdBy).toBe(ACTOR);

      const inProgress = await withActor(() =>
        service.updateGrievance(grievance.id, { status: 'InProgress' }),
      );
      expect(inProgress.status).toBe('InProgress');

      const resolved = await withActor(() =>
        service.updateGrievance(grievance.id, {
          status: 'Resolved',
          resolution: '  Apology issued and charge explained  ',
        }),
      );
      expect(resolved.status).toBe('Resolved');
      expect(resolved.resolution).toBe('Apology issued and charge explained');
      expect(resolved.resolvedBy).toBe(ACTOR);
      expect(resolved.resolvedAt).toBeInstanceOf(Date);

      const events = published.filter(
        (event) =>
          event.tableName === 'grievances' && event.recordId === grievance.id,
      );
      expect(events.some((event) => event.action === 'create')).toBe(true);
      expect(events.filter((event) => event.action === 'update')).toHaveLength(2);
      const resolvedEvent = events.find(
        (event) => event.action === 'update' && event.diff.some((d) => d.field === 'resolution'),
      );
      expect(resolvedEvent?.diff).toEqual(
        expect.arrayContaining([
          { field: 'status', before: 'InProgress', after: 'Resolved' },
          { field: 'resolution', before: null, after: 'Apology issued and charge explained' },
        ]),
      );
      // Grievances never write the patient-table DPDP correction marker.
      expect(await auditRecords(patientId)).toEqual([]);
    });

    it('enforces grievance validation, transition, and terminal-lock rules', async () => {
      const patientId = await createPatient();
      await expect(
        withActor(() =>
          service.createGrievance({
            patientId,
            subject: '   ',
            description: 'Details',
            requesterName: 'Ravi',
          }),
        ),
      ).rejects.toThrow(BadRequestException);
      await expect(
        withActor(() =>
          service.createGrievance({
            patientId,
            subject: 'S'.repeat(201),
            description: 'Details',
            requesterName: 'Ravi',
          }),
        ),
      ).rejects.toThrow(BadRequestException);
      await expect(
        withActor(() =>
          service.createGrievance({
            patientId,
            subject: 'Subject',
            description: '   ',
            requesterName: 'Ravi',
          }),
        ),
      ).rejects.toThrow(BadRequestException);
      await expect(
        withActor(() =>
          service.createGrievance({
            patientId,
            subject: 'Subject',
            description: 'Details',
            requesterName: '   ',
          }),
        ),
      ).rejects.toThrow(BadRequestException);
      await expect(
        withActor(() =>
          service.createGrievance({
            patientId: '00000000-0000-4000-8000-000000000404',
            subject: 'Subject',
            description: 'Details',
            requesterName: 'Ravi',
          }),
        ),
      ).rejects.toThrow(NotFoundException);

      const grievance = await withActor(() =>
        service.createGrievance({
          patientId,
          subject: 'Subject',
          description: 'Details',
          requesterName: 'Ravi',
        }),
      );
      await expect(
        withActor(() =>
          service.updateGrievance(grievance.id, { status: 'Resolved' }),
        ),
      ).rejects.toThrow(BadRequestException);
      await expect(
        withActor(() =>
          service.updateGrievance(grievance.id, { status: 'Open' }),
        ),
      ).rejects.toThrow(ConflictException);
      await expect(
        withActor(() =>
          service.updateGrievance(grievance.id, {
            status: 'InProgress',
            resolution: 'not allowed',
          }),
        ),
      ).rejects.toThrow(BadRequestException);

      const rejected = await withActor(() =>
        service.updateGrievance(grievance.id, {
          status: 'Rejected',
          resolution: 'Outside DPDP grievance scope',
        }),
      );
      expect(rejected.status).toBe('Rejected');
      await expect(
        withActor(() =>
          service.updateGrievance(grievance.id, {
            status: 'Resolved',
            resolution: 'Reopened',
          }),
        ),
      ).rejects.toThrow(ConflictException);
      await expect(
        withActor(() => service.updateGrievance(grievance.id, {})),
      ).rejects.toThrow(BadRequestException);
      await expect(
        withActor(() =>
          service.updateGrievance('00000000-0000-4000-8000-000000000404', {
            status: 'InProgress',
          }),
        ),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('list/get filters and tenant isolation', () => {
    it('filters and paginates data-subject requests and grievances by patient/status/type', async () => {
      const patientA = await createPatient();
      const patientB = await createPatient();
      const openA = await withActor(() =>
        service.createDataSubjectRequest({
          patientId: patientA,
          requestType: 'Access',
          requesterName: 'A',
          description: 'A access',
        }),
      );
      const correctionA = await withActor(() =>
        service.createDataSubjectRequest({
          patientId: patientA,
          requestType: 'Correction',
          requesterName: 'A',
          description: 'A correction',
        }),
      );
      await withActor(() =>
        service.createDataSubjectRequest({
          patientId: patientB,
          requestType: 'Access',
          requesterName: 'B',
          description: 'B access',
        }),
      );
      await withActor(() =>
        service.updateDataSubjectRequest(correctionA.id, { status: 'InProgress' }),
      );

      const byPatientA = await withActor(() =>
        service.listDataSubjectRequests({ patientId: patientA, page: 1, limit: 10 }),
      );
      expect(byPatientA.data.map((r) => r.id).sort()).toEqual(
        [openA.id, correctionA.id].sort(),
      );
      expect(byPatientA.meta.total).toBe(2);

      const corrections = await withActor(() =>
        service.listDataSubjectRequests({ requestType: 'Correction' }),
      );
      expect(corrections.data.map((r) => r.id)).toContain(correctionA.id);
      expect(corrections.data.every((r) => r.requestType === 'Correction')).toBe(true);

      const inProgress = await withActor(() =>
        service.listDataSubjectRequests({ status: 'InProgress' }),
      );
      expect(inProgress.data.map((r) => r.id)).toEqual([correctionA.id]);

      const paged = await withActor(() =>
        service.listDataSubjectRequests({ patientId: patientA, page: 1, limit: 1 }),
      );
      expect(paged.data).toHaveLength(1);
      expect(paged.meta.total).toBe(2);
      expect(paged.meta.totalPages).toBe(2);

      const fetched = await withActor(() =>
        service.getDataSubjectRequest(correctionA.id),
      );
      expect(fetched.id).toBe(correctionA.id);

      // Grievance filters.
      const grievanceA = await withActor(() =>
        service.createGrievance({
          patientId: patientA,
          subject: 'A grievance',
          description: 'A details',
          requesterName: 'A',
        }),
      );
      await withActor(() =>
        service.createGrievance({
          patientId: patientB,
          subject: 'B grievance',
          description: 'B details',
          requesterName: 'B',
        }),
      );
      const grievanceByPatient = await withActor(() =>
        service.listGrievances({ patientId: patientA }),
      );
      expect(grievanceByPatient.data.map((g) => g.id)).toEqual([grievanceA.id]);
      const openGrievances = await withActor(() =>
        service.listGrievances({ status: 'Open' }),
      );
      expect(openGrievances.data.every((g) => g.status === 'Open')).toBe(true);
      expect(openGrievances.data.map((g) => g.id)).toContain(grievanceA.id);
      const fetchedGrievance = await withActor(() =>
        service.getGrievance(grievanceA.id),
      );
      expect(fetchedGrievance.subject).toBe('A grievance');
      await expect(
        withActor(() => service.getGrievance('not-a-uuid')),
      ).rejects.toThrow(BadRequestException);
      await expect(
        withActor(() =>
          service.getGrievance('00000000-0000-4000-8000-000000000404'),
        ),
      ).rejects.toThrow(NotFoundException);
    });

    it('isolates requests and grievances by tenant schema and refuses cross-tenant patient linkage', async () => {
      const tenantB = await ctx.createTenant();
      const patientA = await createPatient(ctx);
      const patientB = await createPatient(tenantB);

      const requestA = await withActor(() =>
        service.createDataSubjectRequest({
          patientId: patientA,
          requestType: 'Access',
          requesterName: 'Tenant A',
          description: 'Tenant A request',
        }),
      );
      const requestB = await withActor(
        () =>
          service.createDataSubjectRequest({
            patientId: patientB,
            requestType: 'Correction',
            requesterName: 'Tenant B',
            description: 'Tenant B request',
          }),
        ACTOR,
        tenantB,
      );
      const grievanceA = await withActor(() =>
        service.createGrievance({
          patientId: patientA,
          subject: 'Tenant A grievance',
          description: 'Details A',
          requesterName: 'Tenant A',
        }),
      );
      const grievanceB = await withActor(
        () =>
          service.createGrievance({
            patientId: patientB,
            subject: 'Tenant B grievance',
            description: 'Details B',
            requesterName: 'Tenant B',
          }),
        ACTOR,
        tenantB,
      );

      const listA = await withActor(() =>
        service.listDataSubjectRequests({ patientId: patientA }),
      );
      expect(listA.data.map((r) => r.id)).toEqual([requestA.id]);
      const listB = await withActor(
        () => service.listDataSubjectRequests(),
        ACTOR,
        tenantB,
      );
      expect(listB.data.map((r) => r.id)).toEqual([requestB.id]);
      const grievancesA = await withActor(() =>
        service.listGrievances({ patientId: patientA }),
      );
      expect(grievancesA.data.map((g) => g.id)).toEqual([grievanceA.id]);
      const grievancesB = await withActor(
        () => service.listGrievances(),
        ACTOR,
        tenantB,
      );
      expect(grievancesB.data.map((g) => g.id)).toEqual([grievanceB.id]);

      // Cross-tenant get/update must look like a missing record.
      await expect(
        withActor(() => service.getDataSubjectRequest(requestB.id)),
      ).rejects.toThrow(NotFoundException);
      await expect(
        withActor(() =>
          service.updateDataSubjectRequest(requestB.id, { status: 'InProgress' }),
        ),
      ).rejects.toThrow(NotFoundException);
      await expect(
        withActor(() => service.getGrievance(grievanceB.id)),
      ).rejects.toThrow(NotFoundException);
      await expect(
        withActor(() =>
          service.updateGrievance(grievanceB.id, { status: 'InProgress' }),
        ),
      ).rejects.toThrow(NotFoundException);

      // Cross-tenant patient linkage is refused.
      await expect(
        withActor(() =>
          service.createDataSubjectRequest({
            patientId: patientB,
            requestType: 'Access',
            requesterName: 'Cross tenant',
            description: 'Cannot link another tenant patient',
          }),
        ),
      ).rejects.toThrow(NotFoundException);
      await expect(
        withActor(() =>
          service.createGrievance({
            patientId: patientB,
            subject: 'Cross tenant',
            description: 'Cannot link another tenant patient',
            requesterName: 'Cross tenant',
          }),
        ),
      ).rejects.toThrow(NotFoundException);
    });
  });
});
