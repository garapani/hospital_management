import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { PatientsService } from '../patients/patients.service.js';
import { PatientNumberGeneratorService } from '../patients/patient-number-generator.service.js';
import { MasterDataService } from '../master-data/master-data.service.js';
import { AppointmentsService } from '../appointments/appointments.service.js';
import { TriageService } from '../clinical/triage/triage.service.js';
import { AdmissionsService } from './admissions.service.js';
import { Admission } from './entities/admission.entity.js';
import { BedTransfer } from './entities/bed-transfer.entity.js';
import { DischargeSummary } from './entities/discharge-summary.entity.js';
import { PdfService } from '@hospital/pdf';
import {
  setupTenantTestContext,
  teardownTenantTestContext,
  TenantTestContext,
} from '../testing/tenant-test-context.js';

describe('AdmissionsService (integration)', () => {
  let ctx: TenantTestContext;
  let ctx2: TenantTestContext;
  let patientsService: PatientsService;
  let masterDataService: MasterDataService;
  let appointmentsService: AppointmentsService;
  let triageService: TriageService;
  let admissionsService: AdmissionsService;

  beforeAll(async () => {
    ctx = await setupTenantTestContext({ namePrefix: 'admissions_svc' });
    ctx2 = await ctx.createTenant();

    const patientSequence = new PatientNumberGeneratorService(
      ctx.tenantConnection,
    );
    patientsService = new PatientsService(
      ctx.tenantConnection,
      patientSequence,
      ctx.accountsService,
      new PdfService(),
    );
    masterDataService = new MasterDataService(ctx.tenantConnection);
    appointmentsService = new AppointmentsService(ctx.tenantConnection);
    triageService = new TriageService(ctx.tenantConnection, ctx.tenantContext);
    admissionsService = new AdmissionsService(
      ctx.tenantConnection,
      ctx.tenantContext,
    );
  });

  afterAll(() => teardownTenantTestContext(ctx));

  async function makePatient(
    tenantCtx: TenantTestContext,
    phoneNumber: string,
  ) {
    return tenantCtx.inTenant(() =>
      patientsService.create({
        firstName: 'Test',
        lastName: 'Patient',
        dateOfBirth: '1990-01-01',
        gender: 'Male',
        phoneNumber,
      }),
    );
  }

  async function makeBed(
    tenantCtx: TenantTestContext,
    wardCode: string,
    bedNumber = '1',
  ) {
    const ward = await tenantCtx.inTenant(async () => {
      try {
        return await masterDataService.createWard({
          wardCode,
          wardName: wardCode,
        });
      } catch (error) {
        if (error instanceof ConflictException) {
          const wards = (await masterDataService.listWards({})).data;
          const existing = wards.find((w) => w.wardCode === wardCode);
          if (existing) {
            return existing;
          }
        }
        throw error;
      }
    });
    return tenantCtx.inTenant(() =>
      masterDataService.createBed({ wardId: ward.id, bedNumber }),
    );
  }

  const DOCTOR_ID = '00000000-0000-4000-8000-0000000000d1';

  it('admits a patient directly and occupies the bed', async () => {
    const patient = await makePatient(ctx, '3330000001');
    const bed = await makeBed(ctx, 'ADT1');

    const admission = await ctx.inTenant(() =>
      admissionsService.admit({
        patientId: patient.id,
        admissionSource: 'Direct',
        admittingDoctorId: DOCTOR_ID,
        bedId: bed.id,
      }),
    );

    expect(admission.status).toBe('Admitted');
    expect(admission.wardId).toBe(bed.wardId);
    expect(admission.bedId).toBe(bed.id);

    const occupiedBed = await ctx.inTenant(() =>
      masterDataService.getBed(bed.id),
    );
    expect(occupiedBed?.status).toBe('Occupied');
  });

  it('admits from an appointment source', async () => {
    const patient = await makePatient(ctx, '3330000002');
    const bed = await makeBed(ctx, 'ADT2');
    const appointment = await ctx.inTenant(() =>
      appointmentsService.create({
        patientId: patient.id,
        firstName: 'Test',
        lastName: 'Patient',
        contactNumber: '3330000002',
        appointmentDate: '2026-08-01',
        appointmentTime: '10:00',
        appointmentType: 'OPD',
      }),
    );

    const admission = await ctx.inTenant(() =>
      admissionsService.admit({
        patientId: patient.id,
        admissionSource: 'OPD',
        sourceAppointmentId: appointment.id,
        admittingDoctorId: DOCTOR_ID,
        bedId: bed.id,
      }),
    );

    expect(admission.sourceAppointmentId).toBe(appointment.id);
    expect(admission.sourceTriageEntryId).toBeNull();
  });

  it('admits from a linked triage entry', async () => {
    const patient = await makePatient(ctx, '3330000003');
    const bed = await makeBed(ctx, 'ADT3');
    const triageEntry = await ctx.inTenant(() =>
      triageService.create({ chiefComplaint: 'Test' }),
    );
    await ctx.inTenant(() =>
      triageService.linkPatient(triageEntry.id, patient.id),
    );

    const admission = await ctx.inTenant(() =>
      admissionsService.admit({
        patientId: patient.id,
        admissionSource: 'ER',
        sourceTriageEntryId: triageEntry.id,
        admittingDoctorId: DOCTOR_ID,
        bedId: bed.id,
      }),
    );

    expect(admission.sourceTriageEntryId).toBe(triageEntry.id);
  });

  it('advances the triage entry status to Admitted and removes it from the active triage board', async () => {
    const patient = await makePatient(ctx, '3330000004');
    const bed = await makeBed(ctx, 'ADT3B');
    const triageEntry = await ctx.inTenant(() =>
      triageService.create({ chiefComplaint: 'Test' }),
    );
    await ctx.inTenant(() =>
      triageService.linkPatient(triageEntry.id, patient.id),
    );

    const activeBefore = await ctx.inTenant(() => triageService.listActive());
    expect(activeBefore.data.some((entry) => entry.id === triageEntry.id)).toBe(
      true,
    );

    await ctx.inTenant(() =>
      admissionsService.admit({
        patientId: patient.id,
        admissionSource: 'ER',
        sourceTriageEntryId: triageEntry.id,
        admittingDoctorId: DOCTOR_ID,
        bedId: bed.id,
      }),
    );

    const updatedEntry = await ctx.inTenant(() =>
      triageService.findOne(triageEntry.id),
    );
    expect(updatedEntry.status).toBe('Admitted');

    const activeAfter = await ctx.inTenant(() => triageService.listActive());
    expect(activeAfter.data.some((entry) => entry.id === triageEntry.id)).toBe(
      false,
    );
  });

  it('rejects admitting from a triage entry linked to a different patient', async () => {
    const patient = await makePatient(ctx, '3330000024');
    const otherPatient = await makePatient(ctx, '3330000025');
    const bed = await makeBed(ctx, 'ADT3C');
    const triageEntry = await ctx.inTenant(() =>
      triageService.create({ chiefComplaint: 'Test' }),
    );
    await ctx.inTenant(() =>
      triageService.linkPatient(triageEntry.id, otherPatient.id),
    );

    await expect(
      ctx.inTenant(() =>
        admissionsService.admit({
          patientId: patient.id,
          admissionSource: 'ER',
          sourceTriageEntryId: triageEntry.id,
          admittingDoctorId: DOCTOR_ID,
          bedId: bed.id,
        }),
      ),
    ).rejects.toThrow(BadRequestException);
  });

  it('rejects admitting from an unlinked (anonymous) triage entry', async () => {
    const bed = await makeBed(ctx, 'ADT4');
    const anonymousEntry = await ctx.inTenant(() =>
      triageService.create({ firstName: 'Unknown' }),
    );

    await expect(
      ctx.inTenant(() =>
        admissionsService.admit({
          patientId: '00000000-0000-0000-0000-000000000000',
          admissionSource: 'ER',
          sourceTriageEntryId: anonymousEntry.id,
          admittingDoctorId: DOCTOR_ID,
          bedId: bed.id,
        }),
      ),
    ).rejects.toThrow(BadRequestException);
  });

  it('rejects providing both sourceAppointmentId and sourceTriageEntryId', async () => {
    const patient = await makePatient(ctx, '3330000005');
    const bed = await makeBed(ctx, 'ADT5');

    await expect(
      ctx.inTenant(() =>
        admissionsService.admit({
          patientId: patient.id,
          admissionSource: 'ER',
          sourceAppointmentId: '00000000-0000-0000-0000-000000000000',
          sourceTriageEntryId: '00000000-0000-0000-0000-000000000000',
          admittingDoctorId: DOCTOR_ID,
          bedId: bed.id,
        }),
      ),
    ).rejects.toThrow(BadRequestException);
  });

  it('rejects admitting into an already-occupied bed', async () => {
    const bed = await makeBed(ctx, 'ADT6');
    const patientA = await makePatient(ctx, '3330000006');
    const patientB = await makePatient(ctx, '3330000007');

    await ctx.inTenant(() =>
      admissionsService.admit({
        patientId: patientA.id,
        admissionSource: 'Direct',
        admittingDoctorId: DOCTOR_ID,
        bedId: bed.id,
      }),
    );

    await expect(
      ctx.inTenant(() =>
        admissionsService.admit({
          patientId: patientB.id,
          admissionSource: 'Direct',
          admittingDoctorId: DOCTOR_ID,
          bedId: bed.id,
        }),
      ),
    ).rejects.toThrow(ConflictException);
  });

  it('rejects admitting an unknown patientId', async () => {
    const bed = await makeBed(ctx, 'ADT6B');

    await expect(
      ctx.inTenant(() =>
        admissionsService.admit({
          patientId: '00000000-0000-0000-0000-000000000000',
          admissionSource: 'Direct',
          admittingDoctorId: DOCTOR_ID,
          bedId: bed.id,
        }),
      ),
    ).rejects.toThrow(NotFoundException);
  });

  it('maps a bed double-booking race at the DB constraint level to ConflictException', async () => {
    // Simulates the losing side of a race between two concurrent admit() calls that
    // both pass the synchronous `bed.status !== 'Available'` check before either
    // commits its Admission insert. Rather than relying on true concurrency (flaky
    // in this environment), we force the same failure deterministically: insert an
    // 'Admitted' row for this bed directly via the repository, bypassing admit()'s
    // own bed-status check entirely, so the Bed row is left 'Available' while an
    // active Admission for it already exists. A subsequent admit() call for a
    // *different* patient into the same bed then passes the bed-status check (bed is
    // still 'Available') and the patient-active-admission pre-check (this patient has
    // none), and only fails when its own Admission insert hits the partial unique
    // index (UQ_admissions_active_bed on (bedId) WHERE status = 'Admitted') — exactly
    // the path the real race would take. This must surface as ConflictException, not
    // a raw QueryFailedError.
    const patientA = await makePatient(ctx, '3330000016');
    const patientB = await makePatient(ctx, '3330000017');
    const bed = await makeBed(ctx, 'ADTRACE');

    await ctx.inTenant(() =>
      ctx.tenantConnection.runInTenantSchema(async (manager) => {
        const repository = manager.getRepository(Admission);
        await repository.save(
          repository.create({
            patientId: patientA.id,
            admissionSource: 'Direct',
            admittingDoctorId: DOCTOR_ID,
            wardId: bed.wardId,
            bedId: bed.id,
            status: 'Admitted',
          }),
        );
      }),
    );

    await expect(
      ctx.inTenant(() =>
        admissionsService.admit({
          patientId: patientB.id,
          admissionSource: 'Direct',
          admittingDoctorId: DOCTOR_ID,
          bedId: bed.id,
        }),
      ),
    ).rejects.toThrow(ConflictException);
  });

  it('rejects admitting a patient who already has an active admission in a different bed', async () => {
    const patient = await makePatient(ctx, '3330000018');
    const bedA = await makeBed(ctx, 'ADT7A');
    const bedB = await makeBed(ctx, 'ADT7B');

    await ctx.inTenant(() =>
      admissionsService.admit({
        patientId: patient.id,
        admissionSource: 'Direct',
        admittingDoctorId: DOCTOR_ID,
        bedId: bedA.id,
      }),
    );

    await expect(
      ctx.inTenant(() =>
        admissionsService.admit({
          patientId: patient.id,
          admissionSource: 'Direct',
          admittingDoctorId: DOCTOR_ID,
          bedId: bedB.id,
        }),
      ),
    ).rejects.toThrow(ConflictException);
  });

  it('UQ_admissions_active_patient rejects a second concurrent Admitted row for the same patient', async () => {
    // admit()'s own pre-check (SELECT then throw) closes the sequential case, but two
    // truly concurrent admit() calls for the same patient can both pass that SELECT
    // before either commits its INSERT. This proves the DB constraint itself — the
    // backstop for that race — actually exists and rejects the second insert, the
    // same way UQ_admissions_active_bed is proven for beds two tests above.
    const patient = await makePatient(ctx, '3330000019');
    const bedA = await makeBed(ctx, 'ADTRACE2A');
    const bedB = await makeBed(ctx, 'ADTRACE2B');

    const results = await ctx.inTenant(() =>
      ctx.tenantConnection.runInTenantSchema((manager) => {
        const repository = manager.getRepository(Admission);
        const admitted = (bedId: string) =>
          repository.save(
            repository.create({
              patientId: patient.id,
              admissionSource: 'Direct',
              admittingDoctorId: DOCTOR_ID,
              wardId: bedA.wardId,
              bedId,
              status: 'Admitted',
            }),
          );
        return Promise.allSettled([admitted(bedA.id), admitted(bedB.id)]);
      }),
    );

    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(results.filter((r) => r.status === 'rejected')).toHaveLength(1);
  });

  it('transfers a patient to a new bed, freeing the old one and occupying the new one', async () => {
    const patient = await makePatient(ctx, '3330000008');
    const bedA = await makeBed(ctx, 'ADT7', 'A');
    const bedB = await makeBed(ctx, 'ADT7', 'B');

    const admission = await ctx.inTenant(() =>
      admissionsService.admit({
        patientId: patient.id,
        admissionSource: 'Direct',
        admittingDoctorId: DOCTOR_ID,
        bedId: bedA.id,
      }),
    );

    const transferred = await ctx.inTenant(() =>
      admissionsService.transfer(admission.id, {
        toBedId: bedB.id,
        transferredBy: DOCTOR_ID,
        reason: 'ICU step-down',
      }),
    );

    expect(transferred.bedId).toBe(bedB.id);
    expect(transferred.wardId).toBe(bedB.wardId);

    const freedBed = await ctx.inTenant(() =>
      masterDataService.getBed(bedA.id),
    );
    expect(freedBed?.status).toBe('Available');
    const occupiedBed = await ctx.inTenant(() =>
      masterDataService.getBed(bedB.id),
    );
    expect(occupiedBed?.status).toBe('Occupied');
  });

  it('rejects transferring into a non-available bed', async () => {
    const patientA = await makePatient(ctx, '3330000009');
    const patientB = await makePatient(ctx, '3330000010');
    const bedA = await makeBed(ctx, 'ADT8', 'A');
    const bedB = await makeBed(ctx, 'ADT8', 'B');

    const admissionA = await ctx.inTenant(() =>
      admissionsService.admit({
        patientId: patientA.id,
        admissionSource: 'Direct',
        admittingDoctorId: DOCTOR_ID,
        bedId: bedA.id,
      }),
    );
    await ctx.inTenant(() =>
      admissionsService.admit({
        patientId: patientB.id,
        admissionSource: 'Direct',
        admittingDoctorId: DOCTOR_ID,
        bedId: bedB.id,
      }),
    );

    await expect(
      ctx.inTenant(() =>
        admissionsService.transfer(admissionA.id, {
          toBedId: bedB.id,
          transferredBy: DOCTOR_ID,
        }),
      ),
    ).rejects.toThrow(ConflictException);
  });

  it('maps a transfer-time bed double-booking race at the DB constraint level to ConflictException', async () => {
    // Mirrors the admit()-race test above: leaves the destination Bed row 'Available'
    // while an active Admission for it already exists (inserted directly, bypassing
    // the normal admit()/transfer() status flip), so transfer()'s synchronous
    // `toBed.status !== 'Available'` check passes and the race can only be caught by
    // the UQ_admissions_active_bed constraint on the admission update itself. Must
    // surface as ConflictException, not a raw QueryFailedError.
    const patientA = await makePatient(ctx, '3330000020');
    const patientC = await makePatient(ctx, '3330000021');
    const bedA = await makeBed(ctx, 'ADTRACE3', 'A');
    const bedB = await makeBed(ctx, 'ADTRACE3', 'B');

    const admissionA = await ctx.inTenant(() =>
      admissionsService.admit({
        patientId: patientA.id,
        admissionSource: 'Direct',
        admittingDoctorId: DOCTOR_ID,
        bedId: bedA.id,
      }),
    );

    await ctx.inTenant(() =>
      ctx.tenantConnection.runInTenantSchema(async (manager) => {
        const repository = manager.getRepository(Admission);
        await repository.save(
          repository.create({
            patientId: patientC.id,
            admissionSource: 'Direct',
            admittingDoctorId: DOCTOR_ID,
            wardId: bedB.wardId,
            bedId: bedB.id,
            status: 'Admitted',
          }),
        );
      }),
    );

    await expect(
      ctx.inTenant(() =>
        admissionsService.transfer(admissionA.id, {
          toBedId: bedB.id,
          transferredBy: DOCTOR_ID,
        }),
      ),
    ).rejects.toThrow(ConflictException);
  });

  it('discharges a patient, freeing the bed', async () => {
    const patient = await makePatient(ctx, '3330000011');
    const bed = await makeBed(ctx, 'ADT9');

    const admission = await ctx.inTenant(() =>
      admissionsService.admit({
        patientId: patient.id,
        admissionSource: 'Direct',
        admittingDoctorId: DOCTOR_ID,
        bedId: bed.id,
      }),
    );

    const discharged = await ctx.inTenant(() =>
      admissionsService.discharge(admission.id, {
        dischargedBy: DOCTOR_ID,
        dischargeType: 'Routine',
        dischargeCondition: 'Improved',
      }),
    );

    expect(discharged.status).toBe('Discharged');
    expect(discharged.dischargeDate).not.toBeNull();

    const freedBed = await ctx.inTenant(() => masterDataService.getBed(bed.id));
    expect(freedBed?.status).toBe('Available');
  });

  it('rejects transfer and discharge on an already-discharged admission', async () => {
    const patient = await makePatient(ctx, '3330000012');
    const bedA = await makeBed(ctx, 'ADT10', 'A');
    const bedB = await makeBed(ctx, 'ADT10', 'B');

    const admission = await ctx.inTenant(() =>
      admissionsService.admit({
        patientId: patient.id,
        admissionSource: 'Direct',
        admittingDoctorId: DOCTOR_ID,
        bedId: bedA.id,
      }),
    );
    await ctx.inTenant(() =>
      admissionsService.discharge(admission.id, { dischargedBy: DOCTOR_ID }),
    );

    await expect(
      ctx.inTenant(() =>
        admissionsService.transfer(admission.id, {
          toBedId: bedB.id,
          transferredBy: DOCTOR_ID,
        }),
      ),
    ).rejects.toThrow(ConflictException);
    await expect(
      ctx.inTenant(() =>
        admissionsService.discharge(admission.id, { dischargedBy: DOCTOR_ID }),
      ),
    ).rejects.toThrow(ConflictException);
  });

  it('lists active admissions, optionally filtered by ward, excluding discharged ones', async () => {
    const patientA = await makePatient(ctx2, '3330000013');
    const patientB = await makePatient(ctx2, '3330000014');
    const bedA = await makeBed(ctx2, 'ADTLIST_A');
    const bedB = await makeBed(ctx2, 'ADTLIST_B');

    const admissionA = await ctx2.inTenant(() =>
      admissionsService.admit({
        patientId: patientA.id,
        admissionSource: 'Direct',
        admittingDoctorId: DOCTOR_ID,
        bedId: bedA.id,
      }),
    );
    const admissionB = await ctx2.inTenant(() =>
      admissionsService.admit({
        patientId: patientB.id,
        admissionSource: 'Direct',
        admittingDoctorId: DOCTOR_ID,
        bedId: bedB.id,
      }),
    );
    await ctx2.inTenant(() =>
      admissionsService.discharge(admissionB.id, { dischargedBy: DOCTOR_ID }),
    );

    const all = await ctx2.inTenant(() => admissionsService.listActive());
    expect(all.some((a) => a.id === admissionA.id)).toBe(true);
    expect(all.some((a) => a.id === admissionB.id)).toBe(false);

    const filtered = await ctx2.inTenant(() =>
      admissionsService.listActive(admissionA.wardId),
    );
    expect(filtered.some((a) => a.id === admissionA.id)).toBe(true);

    // Ward Board reads patient display fields off the joined row, not a separate lookup.
    const entryA = filtered.find((a) => a.id === admissionA.id);
    expect(entryA?.patientDisplayName).toBe('Test Patient');
    expect(entryA?.patientNo).toBe(patientA.patientNo);
  });

  it('throws NotFoundException for an unknown admission id', async () => {
    await expect(
      ctx.inTenant(() =>
        admissionsService.findOne('00000000-0000-0000-0000-000000000000'),
      ),
    ).rejects.toThrow(NotFoundException);
  });

  it('enforces tenant isolation for admissions', async () => {
    const patient = await makePatient(ctx, '3330000015');
    const bed = await makeBed(ctx, 'ADTISO');

    const admission = await ctx.inTenant(() =>
      admissionsService.admit({
        patientId: patient.id,
        admissionSource: 'Direct',
        admittingDoctorId: DOCTOR_ID,
        bedId: bed.id,
      }),
    );

    await expect(
      ctx2.inTenant(() => admissionsService.findOne(admission.id)),
    ).rejects.toThrow(NotFoundException);
  });

  it('rejects editing or re-reviewing a discharge summary that has already been reviewed', async () => {
    const patient = await makePatient(ctx, '3330000023');
    const bed = await makeBed(ctx, 'ADTRACE5');
    const admission = await ctx.inTenant(() =>
      admissionsService.admit({
        patientId: patient.id,
        admissionSource: 'Direct',
        admittingDoctorId: DOCTOR_ID,
        bedId: bed.id,
      }),
    );
    await ctx.inTenant(() =>
      admissionsService.discharge(admission.id, { dischargedBy: DOCTOR_ID }),
    );
    const summary = await ctx.inTenant(() =>
      admissionsService.createDischargeSummary({
        admissionId: admission.id,
        patientId: patient.id,
        preparedBy: DOCTOR_ID,
      }),
    );
    await ctx.inTenant(() =>
      admissionsService.reviewDischargeSummary(summary.id, DOCTOR_ID),
    );

    await expect(
      ctx.inTenant(() =>
        admissionsService.updateDischargeSummary(summary.id, {
          primaryDiagnosis: 'Changed after review',
        }),
      ),
    ).rejects.toThrow(ConflictException);
    await expect(
      ctx.inTenant(() =>
        admissionsService.reviewDischargeSummary(summary.id, DOCTOR_ID),
      ),
    ).rejects.toThrow(ConflictException);
  });

  it('UQ_discharge_summaries_admission rejects a second concurrent discharge summary for the same admission', async () => {
    // Mirrors the UQ_admissions_active_patient race test above: proves the DB
    // constraint itself — the backstop for createDischargeSummary()'s sequential
    // select-then-insert "already exists" check — rejects a second concurrent insert.
    const patient = await makePatient(ctx, '3330000022');
    const bed = await makeBed(ctx, 'ADTRACE4');
    const admission = await ctx.inTenant(() =>
      admissionsService.admit({
        patientId: patient.id,
        admissionSource: 'Direct',
        admittingDoctorId: DOCTOR_ID,
        bedId: bed.id,
      }),
    );
    await ctx.inTenant(() =>
      admissionsService.discharge(admission.id, { dischargedBy: DOCTOR_ID }),
    );

    const results = await ctx.inTenant(() =>
      ctx.tenantConnection.runInTenantSchema((manager) => {
        const repository = manager.getRepository(DischargeSummary);
        const create = () =>
          repository.save(
            repository.create({
              admissionId: admission.id,
              patientId: patient.id,
              preparedBy: DOCTOR_ID,
            }),
          );
        return Promise.allSettled([create(), create()]);
      }),
    );

    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(results.filter((r) => r.status === 'rejected')).toHaveLength(1);
  });

  describe('actor fields derive from the authenticated principal, never the caller-supplied value', () => {
    // Unlike ctx.inTenant(), this run() sets an accountId — exactly what
    // TenantContextMiddleware does for a real HTTP request (from req.authContext.sub). The
    // service must record THIS account, ignoring the spoofed value passed to it.
    const AUTHENTICATED_ACCOUNT = '00000000-0000-4000-8000-0000000000aa';

    function withActor<T>(work: () => Promise<T>): Promise<T> {
      return ctx.tenantContext.run(
        {
          tenantId: ctx.tenantId,
          accountId: AUTHENTICATED_ACCOUNT,
          correlationId: 'actor-test',
        },
        work,
      );
    }

    let actorSeq = 0;
    async function makeAdmission() {
      actorSeq += 1;
      const patient = await makePatient(
        ctx,
        `3340000${String(actorSeq).padStart(3, '0')}`,
      );
      const bed = await makeBed(ctx, `ACT${actorSeq}`);
      const admission = await ctx.inTenant(() =>
        admissionsService.admit({
          patientId: patient.id,
          admissionSource: 'Direct',
          admittingDoctorId: DOCTOR_ID,
          bedId: bed.id,
        }),
      );
      return { patient, bed, admission };
    }

    it('transfer records the authenticated account as transferredBy on the bed transfer, not the body value', async () => {
      const { admission } = await makeAdmission();
      const bedB = await makeBed(ctx, `ACTB${actorSeq}`);
      const spoofed = '00000000-0000-4000-8000-0000000000ff';

      await withActor(() =>
        admissionsService.transfer(admission.id, {
          toBedId: bedB.id,
          transferredBy: spoofed,
        }),
      );

      const transfer = await ctx.inTenant(() =>
        ctx.tenantConnection.runInTenantSchema(async (manager) =>
          manager.getRepository(BedTransfer).findOne({
            where: { admissionId: admission.id, toBedId: bedB.id },
          }),
        ),
      );
      expect(transfer).not.toBeNull();
      expect(transfer!.transferredBy).toBe(AUTHENTICATED_ACCOUNT);
    });

    it('discharge records the authenticated account as dischargedBy, not the body value', async () => {
      const { admission } = await makeAdmission();
      const spoofed = '00000000-0000-4000-8000-0000000000ff';

      const discharged = await withActor(() =>
        admissionsService.discharge(admission.id, { dischargedBy: spoofed }),
      );
      expect(discharged.dischargedBy).toBe(AUTHENTICATED_ACCOUNT);
    });

    it('createDischargeSummary records the authenticated account as preparedBy, not the body value', async () => {
      const { patient, admission } = await makeAdmission();
      await withActor(() => admissionsService.discharge(admission.id, {}));
      const spoofed = '00000000-0000-4000-8000-0000000000ff';

      const summary = await withActor(() =>
        admissionsService.createDischargeSummary({
          admissionId: admission.id,
          patientId: patient.id,
          primaryDiagnosis: 'Acute febrile illness',
          preparedBy: spoofed,
        }),
      );
      expect(summary.preparedBy).toBe(AUTHENTICATED_ACCOUNT);
    });

    it('reviewDischargeSummary records the authenticated account as reviewedBy, not the body value', async () => {
      const { patient, admission } = await makeAdmission();
      await withActor(() => admissionsService.discharge(admission.id, {}));
      const summary = await withActor(() =>
        admissionsService.createDischargeSummary({
          admissionId: admission.id,
          patientId: patient.id,
          primaryDiagnosis: 'Acute febrile illness',
          preparedBy: 'ignored',
        }),
      );
      const spoofed = '00000000-0000-4000-8000-0000000000ff';

      const reviewed = await withActor(() =>
        admissionsService.reviewDischargeSummary(summary.id, spoofed),
      );
      expect(reviewed.reviewedBy).toBe(AUTHENTICATED_ACCOUNT);
      expect(reviewed.reviewedAt).not.toBeNull();
    });
  });
});
