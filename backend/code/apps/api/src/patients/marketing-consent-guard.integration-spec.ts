import { ForbiddenException } from '@nestjs/common';
import { PdfService } from '@hospital/pdf';
import { PatientNumberGeneratorService } from './patient-number-generator.service.js';
import { PatientsService } from './patients.service.js';
import { MarketingConsentGuardService } from './marketing-consent-guard.service.js';
import {
  setupTenantTestContext,
  teardownTenantTestContext,
  TenantTestContext,
} from '../testing/tenant-test-context.js';

/**
 * The marketing-send consent boundary (Phase 8.4). No outbound marketing sender exists yet, so
 * these tests stand in for one: a simulated sender calls the guard before recording a send. The
 * guard must fail closed for every state except a current granted Marketing consent.
 */
describe('MarketingConsentGuardService (integration)', () => {
  let ctx: TenantTestContext;
  let service: PatientsService;
  let guard: MarketingConsentGuardService;

  beforeAll(async () => {
    ctx = await setupTenantTestContext({ namePrefix: 'marketing_guard' });
    service = new PatientsService(
      ctx.tenantConnection,
      new PatientNumberGeneratorService(ctx.tenantConnection),
      ctx.accountsService,
      new PdfService(),
    );
    guard = new MarketingConsentGuardService(ctx.tenantConnection);
  });

  afterAll(() => teardownTenantTestContext(ctx));

  async function createPatient(
    phoneNumber: string,
    consents?: Array<{
      consentType: 'Registration' | 'Treatment' | 'Marketing' | 'DataSharing';
      granted: boolean;
    }>,
  ) {
    return service.create({
      firstName: 'Guard',
      lastName: 'Patient',
      gender: 'Female',
      phoneNumber,
      ...(consents ? { consents } : {}),
    });
  }

  /** A minimal simulated sender: the guard is the only thing allowed to decide whether to send. */
  async function attemptMarketingSend(
    patientId: string,
  ): Promise<{ sent: boolean }> {
    try {
      await guard.assertMarketingSendAllowed(patientId);
      return { sent: true };
    } catch (error) {
      if (error instanceof ForbiddenException) {
        return { sent: false };
      }
      throw error;
    }
  }

  it('allows a send ONLY when a current granted Marketing consent exists', async () => {
    await ctx.inTenant(async () => {
      const patient = await createPatient('9000000301', [
        { consentType: 'Registration', granted: true },
        { consentType: 'Treatment', granted: true },
        { consentType: 'Marketing', granted: true },
      ]);

      await expect(guard.isMarketingSendAllowed(patient.id)).resolves.toBe(
        true,
      );
      await expect(
        guard.assertMarketingSendAllowed(patient.id),
      ).resolves.toBeUndefined();
      await expect(attemptMarketingSend(patient.id)).resolves.toEqual({
        sent: true,
      });
    });
  });

  it('denies a send after Marketing consent is withdrawn, even though it was granted before', async () => {
    await ctx.inTenant(async () => {
      const patient = await createPatient('9000000302', [
        { consentType: 'Marketing', granted: true },
      ]);
      await expect(guard.isMarketingSendAllowed(patient.id)).resolves.toBe(
        true,
      );

      const withdrawn = await service.updateConsents(patient.id, {
        consents: [{ consentType: 'Marketing', granted: false }],
      });
      expect(
        withdrawn.find((row) => row.consentType === 'Marketing')?.withdrawnAt,
      ).toBeInstanceOf(Date);

      await expect(guard.isMarketingSendAllowed(patient.id)).resolves.toBe(
        false,
      );
      await expect(
        guard.assertMarketingSendAllowed(patient.id),
      ).rejects.toThrow(ForbiddenException);
      await expect(attemptMarketingSend(patient.id)).resolves.toEqual({
        sent: false,
      });
    });
  });

  it('denies a send when Marketing consent is missing or was explicitly declined', async () => {
    await ctx.inTenant(async () => {
      const noConsents = await createPatient('9000000303');
      const omittedMarketing = await createPatient('9000000304', [
        { consentType: 'Registration', granted: true },
        { consentType: 'Treatment', granted: true },
      ]);
      const declined = await createPatient('9000000305', [
        { consentType: 'Marketing', granted: false },
      ]);

      for (const patient of [noConsents, omittedMarketing, declined]) {
        await expect(guard.isMarketingSendAllowed(patient.id)).resolves.toBe(
          false,
        );
        await expect(attemptMarketingSend(patient.id)).resolves.toEqual({
          sent: false,
        });
      }

      // Unknown and malformed patient ids are denied, not allowed to fall through or error.
      await expect(
        guard.isMarketingSendAllowed('00000000-0000-4000-8000-000000000099'),
      ).resolves.toBe(false);
      await expect(guard.isMarketingSendAllowed('not-a-uuid')).resolves.toBe(
        false,
      );
    });
  });

  it('denies a send to a deactivated patient even if a granted Marketing row remains', async () => {
    await ctx.inTenant(async () => {
      const patient = await createPatient('9000000306', [
        { consentType: 'Marketing', granted: true },
      ]);
      await service.deactivate(patient.id);

      await expect(guard.isMarketingSendAllowed(patient.id)).resolves.toBe(
        false,
      );
      await expect(attemptMarketingSend(patient.id)).resolves.toEqual({
        sent: false,
      });
    });
  });

  it('does not allow one tenant to send to another tenant’s patient', async () => {
    const otherCtx = await ctx.createTenant();
    const otherService = new PatientsService(
      otherCtx.tenantConnection,
      new PatientNumberGeneratorService(otherCtx.tenantConnection),
      otherCtx.accountsService,
      new PdfService(),
    );
    const otherGuard = new MarketingConsentGuardService(
      otherCtx.tenantConnection,
    );

    let patientId = '';
    await ctx.inTenant(async () => {
      const patient = await createPatient('9000000307', [
        { consentType: 'Marketing', granted: true },
      ]);
      patientId = patient.id;
      await expect(guard.isMarketingSendAllowed(patient.id)).resolves.toBe(
        true,
      );
    });

    await otherCtx.inTenant(async () => {
      await expect(otherGuard.isMarketingSendAllowed(patientId)).resolves.toBe(
        false,
      );
      // Sanity: a patient created in the second tenant can be allowed there, so denial above is
      // schema isolation rather than an always-false guard.
      const own = await otherService.create({
        firstName: 'Other',
        lastName: 'Tenant',
        gender: 'Male',
        phoneNumber: '9000000308',
        consents: [{ consentType: 'Marketing', granted: true }],
      });
      await expect(otherGuard.isMarketingSendAllowed(own.id)).resolves.toBe(
        true,
      );
    });
  });
});
