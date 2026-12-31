// Compatibility re-export only. The reserved platform-tenant id helper is shared platform
// infrastructure (scope:platform), so its home is database/platform-tenant.ts — keeping the
// implementation under `tenants` made the accounts domain depend on the tenants domain while
// tenants depends on accounts for bootstrap-admin creation. Existing imports still resolve;
// new code should import from ../database/platform-tenant.js directly.
export * from '../database/platform-tenant.js';
