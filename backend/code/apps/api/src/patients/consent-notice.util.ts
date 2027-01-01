import { createHash } from 'node:crypto';
import { NotFoundException } from '@nestjs/common';
import { EntityManager } from 'typeorm';

/**
 * Shape of a row in the platform-global `consent_notice_versions` table (migration 0111). The
 * table lives in the public schema; it is read with plain SQL rather than a TypeORM entity so it
 * does not have to be added to the tenant DataSource's entity list (it is never written by the
 * tenant-role connection).
 */
export interface ConsentNoticeRecord {
  id: string;
  version: string;
  title: string;
  body: string;
  effectiveFrom: Date | string;
  createdAt: Date | string;
  createdBy: string | null;
}

/**
 * SHA-256 of the notice body exactly as stored (UTF-8). Kept in the same helper as the current
 * notice lookup so the hash recorded on a consent decision and the hash exposed by the API can
 * never be computed from different representations.
 */
export function computeConsentNoticeContentHash(body: string): string {
  return createHash('sha256').update(body, 'utf8').digest('hex');
}

/**
 * The notice in force right now: greatest `effectiveFrom <= now()`, then `createdAt`, then
 * `version` as deterministic tiebreakers. Future-dated versions are stored but not yet current.
 *
 * Runs on the caller's manager inside the tenant-role transaction (search_path
 * `tenant_x, public`); public.consent_notice_versions is granted SELECT to PUBLIC by migration
 * 0111. Returns null when no version has taken effect yet so callers can choose their own
 * failure mode (the HTTP route returns 404; consent capture refuses to record an unattributed
 * decision).
 */
export async function findCurrentConsentNotice(
  manager: EntityManager,
): Promise<ConsentNoticeRecord | null> {
  const rows: ConsentNoticeRecord[] = await manager.query(
    `SELECT id, version, title, body, "effectiveFrom", "createdAt", "createdBy"
     FROM consent_notice_versions
     WHERE "effectiveFrom" <= now()
     ORDER BY "effectiveFrom" DESC, "createdAt" DESC, "version" DESC
     LIMIT 1`,
  );
  return rows[0] ?? null;
}

/**
 * Throws when no notice is in force. Consent capture is fail-closed: recording a decision
 * without a notice version/hash would defeat the attribution this captures.
 */
export async function requireCurrentConsentNotice(
  manager: EntityManager,
): Promise<ConsentNoticeRecord> {
  const notice = await findCurrentConsentNotice(manager);
  if (!notice) {
    throw new NotFoundException('No consent notice is currently published');
  }
  return notice;
}
