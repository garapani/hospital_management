import { PdfService } from '@hospital/pdf';
import { AppointmentsService } from '../appointments/appointments.service.js';
import { HsnSacTaxRatesService } from '../billing/hsn-sac-tax-rates.service.js';
import { PatientNumberGeneratorService } from '../patients/patient-number-generator.service.js';
import { PatientsService } from '../patients/patients.service.js';
import {
  DEMO_DOCTOR_ID,
  ensureDemoDoctorAvailability,
  ensureDemoHsnSacRates,
  ensureDemoPatientConsents,
} from './seed-demo-data.js';
import {
  setupTenantTestContext,
  teardownTenantTestContext,
  TenantTestContext,
} from '../testing/tenant-test-context.js';

/**
 * Coverage + idempotency gate for the three demo-seed areas Phase 7.2 added:
 * doctor schedules/leaves, HSN/SAC tax rates, and DPDP patient consents. Each helper is exercised
 * twice against the same tenant schema — the second run must be a no-op — and the consent helper
 * is proven to work against already-existing patients without overwriting a manual capture.
 */
describe('Demo seed coverage helpers (integration)', () => {
  let ctx: TenantTestContext;
  let appointments: AppointmentsService;
  let hsnSacTaxRates: HsnSacTaxRatesService;
  let patients: PatientsService;

  beforeAll(async () => {
    ctx = await setupTenantTestContext({ namePrefix: 'seed_demo_coverage' });
    appointments = new AppointmentsService(ctx.tenantConnection);
    hsnSacTaxRates = new HsnSacTaxRatesService(
      ctx.tenantConnection,
      ctx.tenantContext,
    );
    patients = new PatientsService(
      ctx.tenantConnection,
      new PatientNumberGeneratorService(ctx.tenantConnection),
      ctx.accountsService,
      new PdfService(),
    );
  });

  afterAll(() => teardownTenantTestContext(ctx));

  it('ensures demo doctor schedules and leaves idempotently', async () => {
    await ctx.inTenant(async () => {
      const first = await ensureDemoDoctorAvailability(appointments);
      expect(first).toEqual({ schedulesEnsured: 6, leavesCreated: 2 });

      const schedules = await appointments.listDoctorSchedules(DEMO_DOCTOR_ID);
      expect(
        schedules.map((s) => [s.dayOfWeek, s.startTime, s.endTime]),
      ).toEqual([
        [1, '09:00', '17:00'],
        [2, '09:00', '17:00'],
        [3, '09:00', '17:00'],
        [4, '09:00', '17:00'],
        [5, '09:00', '17:00'],
        [6, '09:00', '13:00'],
      ]);
      expect(
        schedules.every((s) => s.slotDurationMinutes === 30 && s.isActive),
      ).toBe(true);

      const leaves = await appointments.listDoctorLeaves(DEMO_DOCTOR_ID);
      const leaveKeys = leaves.map((leave) => {
        const leaveDate: unknown = leave.leaveDate;
        return [
          leaveDate instanceof Date
            ? leaveDate.toISOString().slice(0, 10)
            : String(leaveDate).slice(0, 10),
          leave.startTime,
          leave.endTime,
        ];
      });
      expect(leaveKeys).toEqual([
        ['2027-01-15', null, null],
        ['2027-01-20', '14:00', '17:00'],
      ]);

      // Second run must not duplicate leaves or schedules.
      const second = await ensureDemoDoctorAvailability(appointments);
      expect(second).toEqual({ schedulesEnsured: 6, leavesCreated: 0 });
      expect(
        await appointments.listDoctorSchedules(DEMO_DOCTOR_ID),
      ).toHaveLength(6);
      expect(await appointments.listDoctorLeaves(DEMO_DOCTOR_ID)).toHaveLength(
        2,
      );
    });
  });

  it('ensures demo HSN/SAC tax rates idempotently', async () => {
    await ctx.inTenant(async () => {
      const first = await ensureDemoHsnSacRates(
        hsnSacTaxRates,
        ctx.tenantConnection,
      );
      expect(first.created).toEqual([
        '30049099',
        '90189099',
        '999311',
        '999312',
      ]);

      const rates = await hsnSacTaxRates.list();
      expect(
        rates.map((rate) => [rate.code, rate.category, rate.ratePercent]),
      ).toEqual([
        ['30049099', 'HSN', 12],
        ['90189099', 'HSN', 12],
        ['999311', 'SAC', 0],
        ['999312', 'SAC', 0],
      ]);

      const second = await ensureDemoHsnSacRates(
        hsnSacTaxRates,
        ctx.tenantConnection,
      );
      expect(second).toEqual({ created: [] });
      expect(await hsnSacTaxRates.list()).toHaveLength(4);
    });
  });

  it('tops up DPDP consents for already-existing demo patients without overwriting manual captures', async () => {
    await ctx.inTenant(async () => {
      const anita = await patients.create({
        firstName: 'Anita',
        lastName: 'Sharma',
        gender: 'Female',
        dateOfBirth: '1985-04-12',
        phoneNumber: '9811000001',
      });
      const ravi = await patients.create({
        firstName: 'Ravi',
        lastName: 'Kumar',
        gender: 'Male',
        dateOfBirth: '1978-11-02',
        phoneNumber: '9811000002',
      });
      const meera = await patients.create({
        firstName: 'Meera',
        lastName: 'Iyer',
        gender: 'Female',
        dateOfBirth: '1992-06-25',
        phoneNumber: '9811000003',
      });

      // Simulate a manual capture on one demo patient: the helper must leave it alone.
      await patients.updateConsents(anita.id, {
        consents: [
          { consentType: 'Registration', granted: true },
          { consentType: 'Marketing', granted: true },
        ],
      });

      const first = await ensureDemoPatientConsents(
        patients,
        ctx.tenantConnection,
      );
      expect(first).toEqual({ patientsCovered: 2 });

      expect(
        (await patients.getConsents(anita.id)).map((c) => [
          c.consentType,
          c.granted,
        ]),
      ).toEqual([
        ['Registration', true],
        ['Marketing', true],
      ]);
      expect(
        (await patients.getConsents(ravi.id)).map((c) => [
          c.consentType,
          c.granted,
        ]),
      ).toEqual([
        ['Registration', true],
        ['Treatment', true],
        ['Marketing', false],
      ]);
      expect(
        (await patients.getConsents(meera.id)).map((c) => [
          c.consentType,
          c.granted,
        ]),
      ).toEqual([
        ['Registration', true],
        ['Treatment', true],
        ['Marketing', true],
      ]);

      // "Not granted" stays explicit — no grantedAt, and no default grant was invented.
      const raviMarketing = (await patients.getConsents(ravi.id)).find(
        (c) => c.consentType === 'Marketing',
      )!;
      expect(raviMarketing.grantedAt).toBeNull();
      expect(raviMarketing.withdrawnAt).toBeNull();

      // Re-run: no duplicate rows and no state change.
      const second = await ensureDemoPatientConsents(
        patients,
        ctx.tenantConnection,
      );
      expect(second).toEqual({ patientsCovered: 0 });
      expect(await patients.getConsents(ravi.id)).toHaveLength(3);
      expect(await patients.getConsents(meera.id)).toHaveLength(3);
    });
  });

  it('falls back to the first active patients when the onboarding patients are absent', async () => {
    // A tenant seeded by the bulk/manual flow has patients but none of the onboarding phone
    // numbers: consent coverage must still land, idempotently.
    const otherCtx = await ctx.createTenant();
    const otherPatients = new PatientsService(
      otherCtx.tenantConnection,
      new PatientNumberGeneratorService(otherCtx.tenantConnection),
      otherCtx.accountsService,
      new PdfService(),
    );

    await otherCtx.inTenant(async () => {
      const created = [];
      for (let i = 1; i <= 4; i++) {
        created.push(
          await otherPatients.create({
            firstName: `Bulk${i}`,
            lastName: 'Patient',
            gender: i % 2 === 0 ? 'Male' : 'Female',
            phoneNumber: `981100200${i}`,
          }),
        );
      }

      const first = await ensureDemoPatientConsents(
        otherPatients,
        otherCtx.tenantConnection,
      );
      expect(first).toEqual({ patientsCovered: 3 });

      for (let i = 0; i < 3; i++) {
        expect(
          (await otherPatients.getConsents(created[i].id)).map((c) => [
            c.consentType,
            c.granted,
          ]),
        ).toEqual([
          ['Registration', true],
          ['Treatment', true],
          ['Marketing', i === 2],
        ]);
      }
      // The fourth patient is outside the stable fallback target set.
      expect(await otherPatients.getConsents(created[3].id)).toEqual([]);

      const second = await ensureDemoPatientConsents(
        otherPatients,
        otherCtx.tenantConnection,
      );
      expect(second).toEqual({ patientsCovered: 0 });
      expect(await otherPatients.getConsents(created[0].id)).toHaveLength(3);
    });
  });
});
