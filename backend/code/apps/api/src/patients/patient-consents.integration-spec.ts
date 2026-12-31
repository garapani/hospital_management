import { PdfService } from '@hospital/pdf';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { PatientNumberGeneratorService } from './patient-number-generator.service.js';
import { PatientsService } from './patients.service.js';
import { AccountsService } from '../accounts/accounts.service.js';
import {
  setupTenantTestContext,
  teardownTenantTestContext,
  TenantTestContext,
} from '../testing/tenant-test-context.js';

describe('Patient consents (integration)', () => {
  let ctx: TenantTestContext;
  let service: PatientsService;

  beforeAll(async () => {
    ctx = await setupTenantTestContext({ namePrefix: 'patient_consents' });
    const generatorService = new PatientNumberGeneratorService(
      ctx.tenantConnection,
    );
    const accountsService = new AccountsService(
      ctx.tenantConnection,
      ctx.dataSource,
      ctx.tenantContext,
    );
    service = new PatientsService(
      ctx.tenantConnection,
      generatorService,
      accountsService,
      new PdfService(),
    );
  });

  afterAll(() => teardownTenantTestContext(ctx));

  it('captures registration, treatment, and marketing decisions atomically with the patient', async () => {
    await ctx.inTenant(async () => {
      const patient = await service.create({
        firstName: 'Consent',
        lastName: 'Capture',
        gender: 'Female',
        phoneNumber: '9000000101',
        consents: [
          { consentType: 'Registration', granted: true },
          { consentType: 'Treatment', granted: true },
          { consentType: 'Marketing', granted: false },
        ],
      });

      const consents = await service.getConsents(patient.id);
      expect(
        consents.map((consent) => [consent.consentType, consent.granted]),
      ).toEqual([
        ['Registration', true],
        ['Treatment', true],
        ['Marketing', false],
      ]);
      expect(consents[0].grantedAt).toBeInstanceOf(Date);
      expect(consents[1].grantedAt).toBeInstanceOf(Date);
      expect(consents[2].grantedAt).toBeNull();
      expect(consents[2].withdrawnAt).toBeNull();
    });
  });

  it('updates consent, records withdrawal and re-grant timestamps, and preserves the first grant time', async () => {
    await ctx.inTenant(async () => {
      const patient = await service.create({
        firstName: 'Consent',
        lastName: 'Lifecycle',
        gender: 'Male',
        phoneNumber: '9000000102',
        consents: [
          { consentType: 'Registration', granted: true },
          { consentType: 'Treatment', granted: true },
          { consentType: 'Marketing', granted: false },
        ],
      });
      const initial = await service.getConsents(patient.id);
      const initialRegistration = initial.find(
        (row) => row.consentType === 'Registration',
      )!;
      const initialTreatment = initial.find(
        (row) => row.consentType === 'Treatment',
      )!;

      const withdrawn = await service.updateConsents(patient.id, {
        consents: [{ consentType: 'Treatment', granted: false }],
      });
      const withdrawnTreatment = withdrawn.find(
        (row) => row.consentType === 'Treatment',
      )!;
      expect(withdrawnTreatment.granted).toBe(false);
      expect(withdrawnTreatment.grantedAt?.toISOString()).toBe(
        initialTreatment.grantedAt?.toISOString(),
      );
      expect(withdrawnTreatment.withdrawnAt).toBeInstanceOf(Date);

      const regranted = await service.updateConsents(patient.id, {
        consents: [{ consentType: 'Treatment', granted: true }],
      });
      const regrantedTreatment = regranted.find(
        (row) => row.consentType === 'Treatment',
      )!;
      expect(regrantedTreatment.granted).toBe(true);
      expect(regrantedTreatment.withdrawnAt).toBeNull();
      expect(regrantedTreatment.grantedAt).toBeInstanceOf(Date);
      expect(regrantedTreatment.grantedAt!.getTime()).toBeGreaterThanOrEqual(
        withdrawnTreatment.withdrawnAt!.getTime(),
      );

      const unchanged = await service.updateConsents(patient.id, {
        consents: [{ consentType: 'Registration', granted: true }],
      });
      expect(
        unchanged
          .find((row) => row.consentType === 'Registration')!
          .grantedAt?.toISOString(),
      ).toBe(initialRegistration.grantedAt?.toISOString());
    });
  });

  it('rejects duplicate decisions for the same purpose without changing stored state', async () => {
    await ctx.inTenant(async () => {
      const patient = await service.create({
        firstName: 'Consent',
        lastName: 'Duplicate',
        gender: 'Other',
        phoneNumber: '9000000103',
        consents: [{ consentType: 'Marketing', granted: false }],
      });

      await expect(
        service.updateConsents(patient.id, {
          consents: [
            { consentType: 'Marketing', granted: true },
            { consentType: 'Marketing', granted: false },
          ],
        }),
      ).rejects.toThrow(BadRequestException);

      const consents = await service.getConsents(patient.id);
      expect(
        consents.find((row) => row.consentType === 'Marketing')?.granted,
      ).toBe(false);
    });
  });

  it('rejects consent reads for a missing or deactivated patient', async () => {
    await ctx.inTenant(async () => {
      await expect(
        service.getConsents('00000000-0000-4000-8000-000000000099'),
      ).rejects.toThrow(NotFoundException);

      const patient = await service.create({
        firstName: 'Consent',
        lastName: 'Inactive',
        gender: 'Female',
        phoneNumber: '9000000104',
      });
      await service.deactivate(patient.id);

      await expect(service.getConsents(patient.id)).rejects.toThrow(
        NotFoundException,
      );
    });
  });
});
