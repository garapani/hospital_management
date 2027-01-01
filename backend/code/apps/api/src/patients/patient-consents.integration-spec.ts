import { PdfService } from '@hospital/pdf';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { PatientNumberGeneratorService } from './patient-number-generator.service.js';
import { PatientsService } from './patients.service.js';
import { AccountsService } from '../accounts/accounts.service.js';
import { computeConsentNoticeContentHash } from './consent-notice.util.js';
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

  afterEach(async () => {
    // Notice-version tests insert temporary rows into the shared platform table; always remove
    // them so other suites see only the migrated v1 notice as current.
    await ctx.dataSource.query(
      `DELETE FROM consent_notice_versions WHERE version LIKE 'test-8.4-%'`,
    );
  });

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

  it('captures DataSharing at registration as an explicit opt-in and records notice version + hash on every decision', async () => {
    await ctx.inTenant(async () => {
      const notice = await service.getCurrentConsentNotice();
      expect(notice.version).toBe('v1');
      expect(notice.contentHash).toBe(
        computeConsentNoticeContentHash(notice.body),
      );
      expect(notice.contentHash).toMatch(/^[0-9a-f]{64}$/);
      expect(notice.title.length).toBeGreaterThan(0);
      expect(notice.body).toContain('DataSharing');
      expect(Number.isNaN(Date.parse(notice.effectiveFrom))).toBe(false);

      const patient = await service.create({
        firstName: 'Consent',
        lastName: 'DataSharing',
        gender: 'Female',
        phoneNumber: '9000000105',
        consents: [
          { consentType: 'Registration', granted: true },
          { consentType: 'Treatment', granted: true },
          { consentType: 'Marketing', granted: false },
          { consentType: 'DataSharing', granted: true },
        ],
      });

      const consents = await service.getConsents(patient.id);
      expect(
        consents.map((consent) => [
          consent.consentType,
          consent.granted,
          consent.noticeVersion,
          consent.noticeContentHash,
        ]),
      ).toEqual([
        ['Registration', true, notice.version, notice.contentHash],
        ['Treatment', true, notice.version, notice.contentHash],
        ['Marketing', false, notice.version, notice.contentHash],
        ['DataSharing', true, notice.version, notice.contentHash],
      ]);
      const dataSharing = consents.find(
        (row) => row.consentType === 'DataSharing',
      )!;
      expect(dataSharing.grantedAt).toBeInstanceOf(Date);
      expect(dataSharing.withdrawnAt).toBeNull();
      // Declined purposes never get a grant timestamp, and DataSharing is not pre-granted.
      const marketing = consents.find(
        (row) => row.consentType === 'Marketing',
      )!;
      expect(marketing.grantedAt).toBeNull();
    });
  });

  it('never pre-grants DataSharing when registration supplies no decision for it', async () => {
    await ctx.inTenant(async () => {
      const noConsents = await service.create({
        firstName: 'Consent',
        lastName: 'NoDecision',
        gender: 'Male',
        phoneNumber: '9000000106',
      });
      expect(await service.getConsents(noConsents.id)).toEqual([]);

      const preExistingShape = await service.create({
        firstName: 'Consent',
        lastName: 'ThreePurposes',
        gender: 'Female',
        phoneNumber: '9000000107',
        consents: [
          { consentType: 'Registration', granted: true },
          { consentType: 'Treatment', granted: true },
          { consentType: 'Marketing', granted: false },
        ],
      });
      const consents = await service.getConsents(preExistingShape.id);
      expect(consents.map((row) => row.consentType)).toEqual([
        'Registration',
        'Treatment',
        'Marketing',
      ]);
      expect(consents.some((row) => row.consentType === 'DataSharing')).toBe(
        false,
      );
    });
  });

  it('records DataSharing opt-in/withdrawal and notice attribution through the update path', async () => {
    await ctx.inTenant(async () => {
      const notice = await service.getCurrentConsentNotice();
      const patient = await service.create({
        firstName: 'Consent',
        lastName: 'UpdateDataSharing',
        gender: 'Other',
        phoneNumber: '9000000108',
      });

      const granted = await service.updateConsents(patient.id, {
        consents: [
          { consentType: 'DataSharing', granted: true },
          { consentType: 'Marketing', granted: false },
        ],
      });
      const grantedDataSharing = granted.find(
        (row) => row.consentType === 'DataSharing',
      )!;
      expect(grantedDataSharing.granted).toBe(true);
      expect(grantedDataSharing.grantedAt).toBeInstanceOf(Date);
      expect(grantedDataSharing.noticeVersion).toBe(notice.version);
      expect(grantedDataSharing.noticeContentHash).toBe(notice.contentHash);
      const declinedMarketing = granted.find(
        (row) => row.consentType === 'Marketing',
      )!;
      expect(declinedMarketing.granted).toBe(false);
      expect(declinedMarketing.grantedAt).toBeNull();
      expect(declinedMarketing.noticeVersion).toBe(notice.version);

      const withdrawn = await service.updateConsents(patient.id, {
        consents: [
          { consentType: 'DataSharing', granted: false },
          { consentType: 'Marketing', granted: true },
        ],
      });
      const withdrawnDataSharing = withdrawn.find(
        (row) => row.consentType === 'DataSharing',
      )!;
      expect(withdrawnDataSharing.granted).toBe(false);
      expect(withdrawnDataSharing.withdrawnAt).toBeInstanceOf(Date);
      expect(withdrawnDataSharing.noticeVersion).toBe(notice.version);
      expect(withdrawnDataSharing.noticeContentHash).toBe(notice.contentHash);
      expect(
        withdrawn.find((row) => row.consentType === 'Marketing')!.granted,
      ).toBe(true);
    });
  });

  it('preserves pre-versioning consent rows with null notice fields and attributes them on the next decision without moving timestamps', async () => {
    await ctx.inTenant(async () => {
      const patient = await service.create({
        firstName: 'Consent',
        lastName: 'LegacyRow',
        gender: 'Male',
        phoneNumber: '9000000109',
      });
      // Simulate a row captured by the pre-8.4 schema (migration 0107): no notice columns set.
      const legacyGrantedAt = new Date('2026-12-31T00:00:00.000Z');
      await ctx.dataSource.query(
        `INSERT INTO "tenant_${ctx.tenantId}".patient_consents
           ("patientId", "consentType", granted, "grantedAt", "withdrawnAt")
         VALUES ($1, 'Treatment', true, $2, NULL)`,
        [patient.id, legacyGrantedAt.toISOString()],
      );

      const before = await service.getConsents(patient.id);
      expect(before).toHaveLength(1);
      expect(before[0].granted).toBe(true);
      expect(before[0].grantedAt?.toISOString()).toBe(
        legacyGrantedAt.toISOString(),
      );
      expect(before[0].noticeVersion).toBeNull();
      expect(before[0].noticeContentHash).toBeNull();

      const notice = await service.getCurrentConsentNotice();
      // Re-confirming the same state attributes the legacy row to the current notice without
      // changing grantedAt (the original grant time is preserved).
      const after = await service.updateConsents(patient.id, {
        consents: [{ consentType: 'Treatment', granted: true }],
      });
      expect(after[0].granted).toBe(true);
      expect(after[0].grantedAt?.toISOString()).toBe(
        legacyGrantedAt.toISOString(),
      );
      expect(after[0].noticeVersion).toBe(notice.version);
      expect(after[0].noticeContentHash).toBe(notice.contentHash);
    });
  });

  it('captures a newer notice version on registration and update paths, and ignores future-dated versions until effective', async () => {
    const futureBody = 'Future notice wording for a later date';
    const v2Body = 'Updated notice wording with the same four purposes.';
    const v2Hash = computeConsentNoticeContentHash(v2Body);
    await ctx.dataSource.query(
      `INSERT INTO consent_notice_versions (version, title, body, "effectiveFrom", "createdBy")
       VALUES ('test-8.4-future', 'Future notice', $1, now() + interval '1 day', 'test'),
              ('test-8.4-v2', 'Updated consent notice', $2, now(), 'test')`,
      [futureBody, v2Body],
    );

    await ctx.inTenant(async () => {
      const current = await service.getCurrentConsentNotice();
      expect(current.version).toBe('test-8.4-v2');
      expect(current.body).toBe(v2Body);
      expect(current.contentHash).toBe(v2Hash);

      const registered = await service.create({
        firstName: 'Consent',
        lastName: 'NoticeV2',
        gender: 'Female',
        phoneNumber: '9000000110',
        consents: [
          { consentType: 'Treatment', granted: true },
          { consentType: 'DataSharing', granted: true },
        ],
      });
      const registeredConsents = await service.getConsents(registered.id);
      expect(
        registeredConsents.map((row) => [
          row.consentType,
          row.noticeVersion,
          row.noticeContentHash,
        ]),
      ).toEqual([
        ['Treatment', 'test-8.4-v2', v2Hash],
        ['DataSharing', 'test-8.4-v2', v2Hash],
      ]);

      const updated = await service.updateConsents(registered.id, {
        consents: [{ consentType: 'Registration', granted: true }],
      });
      expect(
        updated
          .filter((row) => row.consentType === 'Registration')
          .map((row) => [row.noticeVersion, row.noticeContentHash]),
      ).toEqual([['test-8.4-v2', v2Hash]]);
    });
  });
});
