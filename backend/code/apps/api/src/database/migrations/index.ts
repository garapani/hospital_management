import { InitialPlatformSchema1000000000093 } from './0093-initial-platform-schema.js';
import { InitialTenantSchema2000000000094 } from './0094-initial-tenant-schema.js';
import { AddPatientAllergies3000000000001 } from './0095-add-patient-allergies.js';
import { AddAccountWard3000000000002 } from './0096-add-account-ward.js';
import { AddPatientInsuranceInfo3000000000003 } from './0097-add-patient-insurance-info.js';
import { CreateShiftHandoffNotes3000000000004 } from './0098-create-shift-handoff-notes.js';
import { RestrictPublicSchemaGrants4000000000001 } from './0099-restrict-public-schema-grants.js';
import { CreateCashierShifts3000000000005 } from './0100-create-cashier-shifts.js';
import { AddPaymentTransactionReference3000000000006 } from './0101-add-payment-transaction-reference.js';
import { AddPharmacyWalkInSale3000000000007 } from './0102-add-pharmacy-walk-in-sale.js';
import { CreateOutboxEvents3000000000008 } from './0103-create-outbox-events.js';
import { AddGstStateFields3000000000009 } from './0104-add-gst-state-fields.js';
import { CreateDoctorSchedulesAndLeaves3000000000010 } from './0105-create-doctor-schedules-and-leaves.js';
import { CreateHsnSacTaxRates3000000000011 } from './0106-create-hsn-sac-tax-rates.js';
import { CreatePatientConsents3000000000012 } from './0107-create-patient-consents.js';
import { CreatePlatformHsnSacCatalog4000000000002 } from './0108-create-platform-hsn-sac-catalog.js';
import { CreateHsnSacOverrides3000000000013 } from './0109-create-hsn-sac-overrides.js';
import { AddDataSharingPurposeAndNoticeCapture3000000000014 } from './0110-add-datasharing-purpose-and-notice-capture.js';
import { CreateConsentNoticeVersions4000000000003 } from './0111-create-consent-notice-versions.js';
import { AddHsnSacCodeToCatalogItems3000000000015 } from './0112-add-hsn-sac-code-to-catalog-items.js';
import { CreatePrivacyRequestTables3000000000016 } from './0113-create-privacy-request-tables.js';
import { CreateRetentionPolicyAndBreachContactTables3000000000017 } from './0114-create-retention-policy-and-breach-contact-tables.js';

// Platform-level migrations: create shared/public-schema tables (RBAC catalog, tenant registry).
// Run once by migrate.ts. Never replayed per-tenant schema.
//
// The 92-file migration history (0001-0092) was squashed into these two baselines on 2026-08-27 —
// full record in Development-Standards.md §108. The platform baseline is the consolidated final
// shape of migrations 0001, 0003, 0005, 0027, 0029, 0048, 0050-0052, 0054-0056, 0060, 0064 and
// 0084; the tenant baseline of the 77 tenant-scoped migrations (0002-0092).
//
// ORDERING: TypeORM runs array-loaded migrations in ARRAY order (verified against the
// migrations-table history — see index.spec.ts). Both baselines are IMMUTABLE (never edit them:
// a hand-edit would diverge every fresh schema from the contract). New migrations are APPENDED
// at the end of the relevant array, never inserted mid-array; the name suffix's last-13-digit
// timestamp must stay unique and the modern (3-prefix) block ascending (both enforced by
// index.spec.ts, code-review-findings-2026-08-25 database P3).
export const PLATFORM_MIGRATIONS = [
  InitialPlatformSchema1000000000093,
  RestrictPublicSchemaGrants4000000000001,
  CreatePlatformHsnSacCatalog4000000000002,
  CreateConsentNoticeVersions4000000000003,
];

// Tenant-scoped migrations: create per-tenant-schema tables. Run once per tenant by
// TenantProvisioningService (new tenants) and migrate-tenants.ts (backfilling existing ones).
export const TENANT_MIGRATIONS = [
  InitialTenantSchema2000000000094,
  AddPatientAllergies3000000000001,
  AddAccountWard3000000000002,
  AddPatientInsuranceInfo3000000000003,
  CreateShiftHandoffNotes3000000000004,
  CreateCashierShifts3000000000005,
  AddPaymentTransactionReference3000000000006,
  AddPharmacyWalkInSale3000000000007,
  CreateOutboxEvents3000000000008,
  AddGstStateFields3000000000009,
  CreateDoctorSchedulesAndLeaves3000000000010,
  CreateHsnSacTaxRates3000000000011,
  CreatePatientConsents3000000000012,
  CreateHsnSacOverrides3000000000013,
  AddDataSharingPurposeAndNoticeCapture3000000000014,
  AddHsnSacCodeToCatalogItems3000000000015,
  CreatePrivacyRequestTables3000000000016,
  CreateRetentionPolicyAndBreachContactTables3000000000017,
];
