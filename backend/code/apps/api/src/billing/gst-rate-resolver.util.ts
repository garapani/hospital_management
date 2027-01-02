import type { EntityManager } from 'typeorm';

export type GstRateSource = 'tenant';

export interface ResolvedGstRate {
  code: string;
  ratePercent: number;
  source: GstRateSource;
  effectiveFrom: string;
}

/** HSN/SAC codes are compared case-insensitively and trimmed (legacy behaviour preserved). */
export function normalizeHsnSacCode(code: string): string {
  return String(code ?? '').trim().toUpperCase();
}

function toResolvedRate(
  code: string,
  row: { ratePercent: string | number; effectiveFrom: string },
  source: GstRateSource,
): ResolvedGstRate | null {
  const ratePercent = Number(row.ratePercent);
  if (!Number.isFinite(ratePercent) || ratePercent < 0 || ratePercent > 100) {
    return null;
  }
  return {
    code,
    ratePercent,
    source,
    effectiveFrom: String(row.effectiveFrom).slice(0, 10),
  };
}

/**
 * The single effective-date resolution used by invoice lookup (and, from item 8.2, auto-capture
 * and the manual lookup endpoint):
 *
 *   1. tenant catalog — an ACTIVE `hsn_sac_rate_overrides` entry whose override version with the
 *      greatest `effectiveFrom <= date` exists (tenant schema, resolved via the active manager);
 *   2. no catalog match (null).
 *
 * The tenant is the GST taxpayer, so the tenant's own HSN/SAC catalog is the only source used
 * when invoicing (Tech Lead decision 2027-01-02). The platform-global catalog is an optional
 * template library: a tenant must explicitly import a template into its own catalog before the
 * code/rate can apply; an active global template alone never resolves (and an inactive tenant
 * entry does not fall through to it).
 *
 * Ties are impossible because (parent, effectiveFrom) is unique.
 *
 * `effectiveOn` must already be a validated YYYY-MM-DD string. Callers inside a tenant request
 * pass the tenant-scoped manager so the tenant read shares their transaction snapshot.
 */
export async function resolveEffectiveGstRate(
  manager: EntityManager,
  rawCode: string,
  effectiveOn: string,
): Promise<ResolvedGstRate | null> {
  const code = normalizeHsnSacCode(rawCode);
  if (!code) {
    return null;
  }

  const tenantRows: { ratePercent: string | number; effectiveFrom: string }[] = await manager.query(
    `SELECT v."ratePercent", v."effectiveFrom"::text AS "effectiveFrom"
     FROM hsn_sac_rate_overrides o
     JOIN hsn_sac_rate_override_versions v ON v."overrideId" = o.id
     WHERE o.code = $1 AND o."isActive" = true AND v."effectiveFrom" <= $2::date
     ORDER BY v."effectiveFrom" DESC
     LIMIT 1`,
    [code, effectiveOn],
  );
  if (tenantRows.length > 0) {
    const resolved = toResolvedRate(code, tenantRows[0], 'tenant');
    if (resolved) {
      return resolved;
    }
  }

  return null;
}
