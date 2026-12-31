import { EntityManager } from 'typeorm';
import { TenantContextService } from '@hospital/tenant-context';
import { TenantConnectionService } from '../../database/tenant-connection.service.js';
import { OutboxEvent } from '../../outbox/entities/outbox-event.entity.js';
import { EncountersService } from './encounters.service.js';
import { EncountersController } from './encounters.controller.js';

describe('Encounters PHI read-access auditing', () => {
  function buildService(options?: { failAudit?: boolean }) {
    const save = options?.failAudit
      ? jest.fn().mockRejectedValue(new Error('audit write failed'))
      : jest.fn().mockImplementation(async (x: unknown) => x);
    const create = jest.fn().mockImplementation((x: unknown) => x);
    const qb = {
      where: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      skip: jest.fn().mockReturnThis(),
      take: jest.fn().mockReturnThis(),
      getManyAndCount: jest.fn().mockResolvedValue([[{ id: 'rec-1' }], 1]),
    };
    const manager = {
      createQueryBuilder: jest.fn().mockReturnValue(qb),
      getRepository: jest.fn((entity: unknown) => {
        if (entity === OutboxEvent) {
          return { create, save };
        }
        return {};
      }),
    } as unknown as EntityManager;
    const runInTenantSchema = jest.fn(async (work: (m: EntityManager) => Promise<unknown>) => work(manager));
    const tenantConnection = { runInTenantSchema } as unknown as TenantConnectionService;
    const tenantContext = {
      getAccountId: jest.fn().mockReturnValue('doc-1'),
      getCorrelationId: jest.fn().mockReturnValue('corr-1'),
    } as unknown as TenantContextService;

    return { service: new EncountersService(tenantConnection, tenantContext), save };
  }

  it('audits notes, diagnoses, and prescriptions reads when auditRead: true', async () => {
    const { service, save } = buildService();

    await service.getNotesByPatient('patient-9', {}, { auditRead: true });
    await service.getDiagnosesByPatient('patient-9', {}, { auditRead: true });
    await service.getPrescriptionsByPatient('patient-9', {}, { auditRead: true });

    expect(save).toHaveBeenCalledTimes(3);
    expect(save).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        kind: 'Audit',
        payload: expect.objectContaining({
          tableName: 'clinical_notes',
          recordId: 'patient-9',
          action: 'read',
          changedByAccountId: 'doc-1',
          correlationId: 'corr-1',
        }),
      }),
    );
    expect(save).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        payload: expect.objectContaining({ tableName: 'diagnoses', recordId: 'patient-9', action: 'read' }),
      }),
    );
    expect(save).toHaveBeenNthCalledWith(
      3,
      expect.objectContaining({
        payload: expect.objectContaining({ tableName: 'prescriptions', recordId: 'patient-9', action: 'read' }),
      }),
    );
  });

  it('swallows audit errors so encounter reads still succeed', async () => {
    const { service, save } = buildService({ failAudit: true });

    const result = await service.getNotesByPatient('patient-9', {}, { auditRead: true });

    expect(result.data).toEqual([{ id: 'rec-1' }]);
    expect(save).toHaveBeenCalledTimes(1);
  });

  it('EncountersController passes auditRead: true on all patient-scoped GET routes', async () => {
    const getNotesByPatient = jest.fn().mockResolvedValue({ data: [] });
    const getDiagnosesByPatient = jest.fn().mockResolvedValue({ data: [] });
    const getPrescriptionsByPatient = jest.fn().mockResolvedValue({ data: [] });
    const controller = new EncountersController({
      getNotesByPatient,
      getDiagnosesByPatient,
      getPrescriptionsByPatient,
    } as unknown as EncountersService);

    await controller.getNotesByPatient('p1', {});
    await controller.getDiagnosesByPatient('p1', {});
    await controller.getPrescriptionsByPatient('p1', {});

    expect(getNotesByPatient).toHaveBeenCalledWith('p1', {}, { auditRead: true });
    expect(getDiagnosesByPatient).toHaveBeenCalledWith('p1', {}, { auditRead: true });
    expect(getPrescriptionsByPatient).toHaveBeenCalledWith('p1', {}, { auditRead: true });
  });
});
