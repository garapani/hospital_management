import { NotFoundException } from '@nestjs/common';
import { EntityManager } from 'typeorm';
import { TenantContextService } from '@hospital/tenant-context';
import { PdfService } from '@hospital/pdf';
import { TenantConnectionService } from '../database/tenant-connection.service.js';
import { AccountsService } from '../accounts/accounts.service.js';
import { OutboxEvent } from '../outbox/entities/outbox-event.entity.js';
import { PatientNumberGeneratorService } from './patient-number-generator.service.js';
import { PatientsService } from './patients.service.js';
import { PatientsController } from './patients.controller.js';

describe('Patients PHI read-access auditing', () => {
  const samplePatient = { id: 'patient-1', patientNo: 'PAT-1', isActive: true };

  function buildService(options?: { failAudit?: boolean; patient?: unknown }) {
    const save = options?.failAudit
      ? jest.fn().mockRejectedValue(new Error('audit db down'))
      : jest.fn().mockImplementation(async (x: unknown) => x);
    const create = jest.fn().mockImplementation((x: unknown) => x);
    const manager = {
      findOne: jest.fn().mockResolvedValue(options?.patient === undefined ? samplePatient : options.patient),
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
      getAccountId: jest.fn().mockReturnValue('acc-42'),
      getCorrelationId: jest.fn().mockReturnValue('corr-99'),
    } as unknown as TenantContextService;

    const service = new PatientsService(
      tenantConnection,
      {} as PatientNumberGeneratorService,
      {} as AccountsService,
      {} as PdfService,
      tenantContext,
    );
    return { service, save, create, runInTenantSchema };
  }

  it('writes an Audit OutboxEvent when findOne is called with { auditRead: true }', async () => {
    const { service, save } = buildService();

    const patient = await service.findOne('patient-1', { auditRead: true });

    expect(patient).toEqual(samplePatient);
    expect(save).toHaveBeenCalledTimes(1);
    expect(save).toHaveBeenCalledWith(
      expect.objectContaining({
        kind: 'Audit',
        payload: expect.objectContaining({
          tableName: 'patients',
          recordId: 'patient-1',
          action: 'read',
          changedByAccountId: 'acc-42',
          correlationId: 'corr-99',
        }),
      }),
    );
  });

  it('does not write a read audit when called without auditRead option (internal callers)', async () => {
    const { service, save } = buildService();

    await service.findOne('patient-1');

    expect(save).not.toHaveBeenCalled();
  });

  it('does not fail the read when recording the audit event throws', async () => {
    const { service, save } = buildService({ failAudit: true });

    const patient = await service.findOne('patient-1', { auditRead: true });

    expect(patient).toEqual(samplePatient);
    expect(save).toHaveBeenCalledTimes(1);
  });

  it('does not write a read audit when the patient is not found', async () => {
    const { service, save } = buildService({ patient: null });

    await expect(service.findOne('missing', { auditRead: true })).rejects.toThrow(NotFoundException);
    expect(save).not.toHaveBeenCalled();
  });

  it('PatientsController.findOne requests auditRead: true', async () => {
    const findOne = jest.fn().mockResolvedValue(samplePatient);
    const controller = new PatientsController({ findOne } as unknown as PatientsService);

    await controller.findOne('patient-1');

    expect(findOne).toHaveBeenCalledWith('patient-1', { auditRead: true });
  });
});
