import type { EntityManager } from 'typeorm';

export type GstRateSource = 'tenant' | 'global';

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
 *   1. tenant override — an ACTIVE `hsn_sac_rate_overrides` entry whose override version with the
 *      greatest `effectiveFrom <= date` exists (tenant schema, resolved via the active manager);
 *   2. platform-global catalog — an ACTIVE `public.hsn_sac_catalog` entry whose version with the
 *      greatest `effectiveFrom <= date` exists;
 *   3. no catalog match (null).
 *
 * Precedence is by code+date, not bypassing: an override whose only versions start after `date`
 * does not shadow the global rate for `date`; an inactive override entry is ignored and falls
 * through to the global rate. Ties are impossible because (parent, effectiveFrom) is unique.
 *
 * `effectiveOn` must already be a validated YYYY-MM-DD string. Callers inside a tenant request
 * pass the tenant-scoped manager (so the override read and the global read share one snapshot and
 * one transaction); `public.` is spelled out for the global tables because tenant search_path
 * includes `public` as a fallback but that fallback depends on session state.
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

  const globalRows: { ratePercent: string | number; effectiveFrom: string }[] = await manager.query(
    `SELECT v."ratePercent", v."effectiveFrom"::text AS "effectiveFrom"
     FROM public.hsn_sac_catalog c
     JOIN public.hsn_sac_rate_versions v ON v."catalogId" = c.id
     WHERE c.code = $1 AND c."isActive" = true AND v."effectiveFrom" <= $2::date
     ORDER BY v."effectiveFrom" DESC
     LIMIT 1`,
    [code, effectiveOn],
  );
  if (globalRows.length > 0) {
    return toResolvedRate(code, globalRows[0], 'global');
  }

  return null;
}
