import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { EntityManager, In } from 'typeorm';
import { TenantConnectionService } from '../database/tenant-connection.service.js';
import { TenantContextService } from '@hospital/tenant-context';
import { buildAuditDiff } from '@hospital/audit-emitter';
import { AuditRecord } from '../audit/entities/audit-record.entity.js';
import { HsnSacCategory } from './entities/hsn-sac-catalog.entity.js';
import { HsnSacRateOverride } from './entities/hsn-sac-rate-override.entity.js';
import { HsnSacRateOverrideVersion } from './entities/hsn-sac-rate-override-version.entity.js';
import { normalizeDateOnly, todayInIndia } from './gst-date.util.js';
import { normalizeHsnSacCode } from './gst-rate-resolver.util.js';
import { roundMoney } from './money.util.js';
import type { HsnSacOverrideEntryResponseDto } from './dto/hsn-sac-override-entry-response.dto.js';
import type { HsnSacOverrideVersionResponseDto } from './dto/hsn-sac-override-version-response.dto.js';
import type { HsnSacOverrideHistoryResponseDto } from './dto/hsn-sac-override-history-response.dto.js';
import type { HsnSacTemplateEntryResponseDto } from './dto/hsn-sac-template-entry-response.dto.js';
import type { HsnSacTemplateImportResultResponseDto } from './dto/hsn-sac-template-import-result-response.dto.js';
import type { HsnSacTemplateImportSkippedDto } from './dto/hsn-sac-template-import-skipped-response.dto.js';
import type { GstSummaryReportDto } from './dto/gst-summary-report-response.dto.js';
import type { GstSummaryRowDto } from './dto/gst-summary-row-response.dto.js';
import type { GstSummaryTotalsDto } from './dto/gst-summary-totals-response.dto.js';

export interface CreateHsnSacTaxRateInput {
  code: string;
  description: string;
  ratePercent: number;
  category: HsnSacCategory;
  /** Defaults to today (India business date). */
  effectiveFrom?: string;
}

export interface UpdateHsnSacTaxRateInput {
  description?: string;
  ratePercent?: number;
  category?: HsnSacCategory;
  isActive?: boolean;
  /** Defaults to today (India business date) when a rate change is supplied. */
  effectiveFrom?: string;
}

interface EntrySnapshot {
  code: string;
  description: string;
  category: HsnSacCategory;
  isActive: boolean;
}

interface VersionSnapshot {
  overrideId: string;
  ratePercent: number;
  effectiveFrom: string;
}

function validateRatePercent(value: number): number {
  const rate = Number(value);
  if (!Number.isFinite(rate) || rate < 0 || rate > 100) {
    throw new BadRequestException('ratePercent must be a finite number between 0 and 100');
  }
  return rate;
}

function iso(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : String(value);
}

/**
 * Tenant-facing HSN/SAC catalog API plus the existing GST summary report.
 *
 * The tenant is the GST taxpayer, so its own catalog is the only source used when invoicing
 * (Tech Lead decision 2027-01-02): `hsn_sac_rate_overrides` (identity/active flag) +
 * `hsn_sac_rate_override_versions` (effective-dated rates). An ACTIVE tenant entry whose version
 * with the greatest `effectiveFrom <= date` exists resolves; otherwise there is no match and the
 * caller falls back to `billing_settings.defaultTaxPercent` (see `gst-rate-resolver.util.ts`).
 * Catalog changes write explicit `audit_records` rows in the same tenant transaction.
 *
 * The platform-global catalog is an optional template library: tenants browse the active entries
 * (`listTemplates`) and copy selected codes plus all of their effective-dated versions into their
 * own catalog (`importTemplates`). A template never resolves implicitly; existing tenant entries
 * are skipped on import, never overwritten. The table/route names keep the legacy `override`
 * vocabulary for backward compatibility; the UI and docs call this the tenant HSN/SAC catalog.
 *
 * The legacy request/response shape of GET/POST/PATCH /billing/hsn-sac-rates is preserved for
 * the existing frontend (the UI rebuild is item 8.7), with `effectiveFrom` added for the version
 * represented by `ratePercent`; new version/history routes are additive.
 */
@Injectable()
export class HsnSacTaxRatesService {
  constructor(
    private readonly tenantConnection: TenantConnectionService,
    private readonly tenantContext: TenantContextService,
  ) {}

  async list(): Promise<HsnSacOverrideEntryResponseDto[]> {
    return this.tenantConnection.runInTenantSchema(async (manager) => {
      const entries = await manager
        .getRepository(HsnSacRateOverride)
        .find({ order: { code: 'ASC' } });
      const versions = entries.length
        ? await manager.getRepository(HsnSacRateOverrideVersion).find({
            where: { overrideId: In(entries.map((entry) => entry.id)) },
            order: { overrideId: 'ASC', effectiveFrom: 'ASC' },
          })
        : [];
      return entries.map((entry) => this.toEntryDto(entry, versions));
    });
  }

  async getHistory(id: string): Promise<HsnSacOverrideHistoryResponseDto> {
    return this.tenantConnection.runInTenantSchema(async (manager) => {
      const entry = await manager.getRepository(HsnSacRateOverride).findOne({ where: { id } });
      if (!entry) {
        throw new NotFoundException(`HSN/SAC tax rate override ${id} not found`);
      }
      const versions = await manager
        .getRepository(HsnSacRateOverrideVersion)
        .find({ where: { overrideId: id }, order: { effectiveFrom: 'ASC' } });
      const recordIds = [entry.id, ...versions.map((version) => version.id)];
      const auditRows = await manager.getRepository(AuditRecord).find({
        where: [
          { tableName: 'hsn_sac_rate_overrides', recordId: In(recordIds) },
          { tableName: 'hsn_sac_rate_override_versions', recordId: In(recordIds) },
        ],
        order: { occurredAt: 'DESC' },
      });
      return {
        entry: this.toEntryDto(entry, versions),
        versions: versions.map((version) => this.toVersionDto(version)),
        auditTrail: auditRows.map((row) => ({
          id: row.id,
          tableName: row.tableName,
          recordId: row.recordId,
          action: row.action,
          changedByAccountId: row.changedByAccountId,
          correlationId: row.correlationId,
          diff: row.diff,
          occurredAt: iso(row.occurredAt),
        })),
      };
    });
  }

  /**
   * Lists the platform-global template library's ACTIVE entries with the rate effective on
   * `effectiveOn` (default today, India business date). Read-only reference data: importing is a
   * separate, explicit write into the tenant catalog. Inactive template entries and the platform
   * audit trail are never exposed here.
   */
  async listTemplates(effectiveOn?: string): Promise<HsnSacTemplateEntryResponseDto[]> {
    const date = effectiveOn ? normalizeDateOnly(effectiveOn) : todayInIndia();
    return this.tenantConnection.runInTenantSchema(async (manager) => {
      const rows: {
        id: string;
        code: string;
        description: string;
        category: HsnSacCategory;
        isActive: boolean;
        ratePercent: string | null;
        effectiveFrom: string | null;
      }[] = await manager.query(
        `SELECT c.id, c.code, c.description, c.category, c."isActive",
                v."ratePercent", v."effectiveFrom"
         FROM public.hsn_sac_catalog c
         LEFT JOIN LATERAL (
           SELECT "ratePercent", "effectiveFrom"::text AS "effectiveFrom"
           FROM public.hsn_sac_rate_versions
           WHERE "catalogId" = c.id AND "effectiveFrom" <= $1::date
           ORDER BY "effectiveFrom" DESC
           LIMIT 1
         ) v ON true
         WHERE c."isActive" = true
         ORDER BY c.code ASC`,
        [date],
      );
      return rows.map((row) => ({
        id: row.id,
        code: row.code,
        description: row.description,
        category: row.category,
        isActive: row.isActive,
        effectiveRatePercent: row.ratePercent === null ? null : Number(row.ratePercent),
        effectiveFrom: row.effectiveFrom ?? null,
      }));
    });
  }

  /**
   * Copies the requested platform-global template codes into this tenant's HSN/SAC catalog:
   * entry metadata (code/description/category, active) plus EVERY effective-dated rate version,
   * so later tenant versioning/history starts from the template's schedule. The import is
   * tenant-scoped (tenant schema only) and audited like a manual create. A code the tenant already
   * has is skipped (`already-exists`), never overwritten; unknown/inactive/template-without-rate
   * codes are skipped with their reason. Codes are de-duplicated before processing.
   */
  async importTemplates(codes: string[]): Promise<HsnSacTemplateImportResultResponseDto> {
    const normalized = Array.from(
      new Set(codes.map((code) => normalizeHsnSacCode(code)).filter((code) => code.length > 0)),
    );
    if (normalized.length === 0) {
      throw new BadRequestException('codes must contain at least one HSN/SAC code');
    }
    return this.tenantConnection.runInTenantSchema(async (manager) => {
      const entryRepo = manager.getRepository(HsnSacRateOverride);
      const versionRepo = manager.getRepository(HsnSacRateOverrideVersion);
      const actor = this.tenantContext.getAccountId() ?? null;
      const imported: HsnSacOverrideEntryResponseDto[] = [];
      const skipped: HsnSacTemplateImportSkippedDto[] = [];

      for (const code of normalized) {
        const existing = await entryRepo.findOne({ where: { code } });
        if (existing) {
          skipped.push({ code, reason: 'already-exists' });
          continue;
        }
        const templateRows: {
          id: string;
          code: string;
          description: string;
          category: HsnSacCategory;
          isActive: boolean;
        }[] = await manager.query(
          `SELECT id, code, description, category, "isActive"
           FROM public.hsn_sac_catalog
           WHERE code = $1`,
          [code],
        );
        const template = templateRows[0];
        if (!template) {
          skipped.push({ code, reason: 'not-found' });
          continue;
        }
        if (!template.isActive) {
          skipped.push({ code, reason: 'inactive' });
          continue;
        }
        const versionRows: { ratePercent: string; effectiveFrom: string }[] =
          await manager.query(
            `SELECT "ratePercent", "effectiveFrom"::text AS "effectiveFrom"
             FROM public.hsn_sac_rate_versions
             WHERE "catalogId" = $1
             ORDER BY "effectiveFrom" ASC`,
            [template.id],
          );
        if (versionRows.length === 0) {
          skipped.push({ code, reason: 'no-rate' });
          continue;
        }

        const entry = await entryRepo.save(
          entryRepo.create({
            code: template.code,
            description: template.description,
            category: template.category,
            isActive: true,
            createdBy: actor,
            updatedBy: actor,
          }),
        );
        const versions: HsnSacRateOverrideVersion[] = [];
        for (const versionRow of versionRows) {
          const version = await versionRepo.save(
            versionRepo.create({
              overrideId: entry.id,
              ratePercent: Number(versionRow.ratePercent),
              effectiveFrom: versionRow.effectiveFrom,
              createdBy: actor,
              updatedBy: actor,
            }),
          );
          versions.push(version);
        }
        await this.writeAudit(
          manager,
          'hsn_sac_rate_overrides',
          entry.id,
          'create',
          null,
          this.entrySnapshot(entry),
        );
        for (const version of versions) {
          await this.writeAudit(
            manager,
            'hsn_sac_rate_override_versions',
            version.id,
            'create',
            null,
            this.versionSnapshot(version),
          );
        }
        imported.push(this.toEntryDto(entry, versions));
      }

      return { imported, skipped };
    });
  }

  async create(input: CreateHsnSacTaxRateInput): Promise<HsnSacOverrideEntryResponseDto> {
    const code = normalizeHsnSacCode(input.code);
    if (!code) {
      throw new BadRequestException('code is required');
    }
    const description = input.description.trim();
    if (!description) {
      throw new BadRequestException('description is required');
    }
    const ratePercent = validateRatePercent(input.ratePercent);
    const effectiveFrom = input.effectiveFrom
      ? normalizeDateOnly(input.effectiveFrom)
      : todayInIndia();

    return this.tenantConnection.runInTenantSchema(async (manager) => {
      const entryRepo = manager.getRepository(HsnSacRateOverride);
      const existing = await entryRepo.findOne({ where: { code } });
      if (existing) {
        throw new ConflictException(`HSN/SAC tax rate code "${code}" already exists`);
      }
      const actor = this.tenantContext.getAccountId() ?? null;
      const entry = await entryRepo.save(
        entryRepo.create({
          code,
          description,
          category: input.category,
          isActive: true,
          createdBy: actor,
          updatedBy: actor,
        }),
      );
      const versionRepo = manager.getRepository(HsnSacRateOverrideVersion);
      const version = await versionRepo.save(
        versionRepo.create({
          overrideId: entry.id,
          ratePercent,
          effectiveFrom,
          createdBy: actor,
          updatedBy: actor,
        }),
      );
      await this.writeAudit(manager, 'hsn_sac_rate_overrides', entry.id, 'create', null, this.entrySnapshot(entry));
      await this.writeAudit(
        manager,
        'hsn_sac_rate_override_versions',
        version.id,
        'create',
        null,
        this.versionSnapshot(version),
      );
      return this.toEntryDto(entry, [version]);
    });
  }

  async update(id: string, input: UpdateHsnSacTaxRateInput): Promise<HsnSacOverrideEntryResponseDto> {
    if (input.effectiveFrom !== undefined && input.ratePercent === undefined) {
      throw new BadRequestException('effectiveFrom can only be supplied together with ratePercent');
    }
    return this.tenantConnection.runInTenantSchema(async (manager) => {
      const entryRepo = manager.getRepository(HsnSacRateOverride);
      const entry = await entryRepo.findOne({ where: { id }, lock: { mode: 'pessimistic_write' } });
      if (!entry) {
        throw new NotFoundException(`HSN/SAC tax rate ${id} not found`);
      }
      const actor = this.tenantContext.getAccountId() ?? null;
      const before = this.entrySnapshot(entry);
      if (input.description !== undefined) {
        const description = input.description.trim();
        if (!description) {
          throw new BadRequestException('description cannot be blank');
        }
        entry.description = description;
      }
      if (input.category !== undefined) entry.category = input.category;
      if (input.isActive !== undefined) entry.isActive = input.isActive;
      if (JSON.stringify(before) !== JSON.stringify(this.entrySnapshot(entry))) {
        entry.updatedBy = actor;
        await entryRepo.save(entry);
        await this.writeAudit(
          manager,
          'hsn_sac_rate_overrides',
          entry.id,
          'update',
          before,
          this.entrySnapshot(entry),
        );
      }

      if (input.ratePercent !== undefined) {
        const ratePercent = validateRatePercent(input.ratePercent);
        const effectiveFrom = input.effectiveFrom ? normalizeDateOnly(input.effectiveFrom) : todayInIndia();
        const today = todayInIndia();
        if (effectiveFrom < today) {
          throw new BadRequestException(
            `effectiveFrom ${effectiveFrom} is in the past; rate changes must be effective today or later`,
          );
        }
        const versionRepo = manager.getRepository(HsnSacRateOverrideVersion);
        const existingVersion = await versionRepo.findOne({
          where: { overrideId: id, effectiveFrom },
        });
        if (existingVersion) {
          if (Number(existingVersion.ratePercent) !== ratePercent) {
            const versionBefore = this.versionSnapshot(existingVersion);
            existingVersion.ratePercent = ratePercent;
            existingVersion.updatedBy = actor;
            const saved = await versionRepo.save(existingVersion);
            await this.writeAudit(
              manager,
              'hsn_sac_rate_override_versions',
              saved.id,
              'update',
              versionBefore,
              this.versionSnapshot(saved),
            );
          }
        } else {
          const version = await versionRepo.save(
            versionRepo.create({
              overrideId: id,
              ratePercent,
              effectiveFrom,
              createdBy: actor,
              updatedBy: actor,
            }),
          );
          await this.writeAudit(
            manager,
            'hsn_sac_rate_override_versions',
            version.id,
            'create',
            null,
            this.versionSnapshot(version),
          );
        }
      }

      const versions = await manager
        .getRepository(HsnSacRateOverrideVersion)
        .find({ where: { overrideId: id }, order: { effectiveFrom: 'ASC' } });
      return this.toEntryDto(entry, versions);
    });
  }

  async addVersion(
    id: string,
    input: { ratePercent: number; effectiveFrom: string },
  ): Promise<HsnSacOverrideVersionResponseDto> {
    const ratePercent = validateRatePercent(input.ratePercent);
    const effectiveFrom = normalizeDateOnly(input.effectiveFrom);
    const today = todayInIndia();
    if (effectiveFrom < today) {
      throw new BadRequestException(
        `effectiveFrom ${effectiveFrom} is in the past; new versions must be effective today or later`,
      );
    }
    return this.tenantConnection.runInTenantSchema(async (manager) => {
      const entry = await manager
        .getRepository(HsnSacRateOverride)
        .findOne({ where: { id }, lock: { mode: 'pessimistic_write' } });
      if (!entry) {
        throw new NotFoundException(`HSN/SAC tax rate override ${id} not found`);
      }
      const repo = manager.getRepository(HsnSacRateOverrideVersion);
      const duplicate = await repo.findOne({ where: { overrideId: id, effectiveFrom } });
      if (duplicate) {
        throw new ConflictException(
          `HSN/SAC override "${entry.code}" already has a rate version effective ${effectiveFrom}`,
        );
      }
      const actor = this.tenantContext.getAccountId() ?? null;
      const version = await repo.save(
        repo.create({
          overrideId: id,
          ratePercent,
          effectiveFrom,
          createdBy: actor,
          updatedBy: actor,
        }),
      );
      await this.writeAudit(
        manager,
        'hsn_sac_rate_override_versions',
        version.id,
        'create',
        null,
        this.versionSnapshot(version),
      );
      return this.toVersionDto(version);
    });
  }

  async updateVersion(
    id: string,
    versionId: string,
    input: { ratePercent?: number; effectiveFrom?: string },
  ): Promise<HsnSacOverrideVersionResponseDto> {
    if (input.ratePercent === undefined && input.effectiveFrom === undefined) {
      throw new BadRequestException('At least one of ratePercent or effectiveFrom must be provided');
    }
    const today = todayInIndia();
    return this.tenantConnection.runInTenantSchema(async (manager) => {
      await manager
        .getRepository(HsnSacRateOverride)
        .findOne({ where: { id }, lock: { mode: 'pessimistic_write' } });
      const repo = manager.getRepository(HsnSacRateOverrideVersion);
      const version = await repo.findOne({ where: { id: versionId, overrideId: id } });
      if (!version) {
        throw new NotFoundException(`Override version ${versionId} not found for override ${id}`);
      }
      if (version.effectiveFrom < today) {
        throw new ConflictException(
          `Override version effective ${version.effectiveFrom} is historical and immutable; add a new version from today instead`,
        );
      }
      const before = this.versionSnapshot(version);
      const nextEffectiveFrom =
        input.effectiveFrom !== undefined ? normalizeDateOnly(input.effectiveFrom) : version.effectiveFrom;
      if (nextEffectiveFrom < today) {
        throw new BadRequestException(
          `effectiveFrom ${nextEffectiveFrom} is in the past; editable versions must stay effective today or later`,
        );
      }
      if (nextEffectiveFrom !== version.effectiveFrom) {
        const duplicate = await repo.findOne({ where: { overrideId: id, effectiveFrom: nextEffectiveFrom } });
        if (duplicate) {
          throw new ConflictException(`Override already has a rate version effective ${nextEffectiveFrom}`);
        }
        version.effectiveFrom = nextEffectiveFrom;
      }
      if (input.ratePercent !== undefined) {
        version.ratePercent = validateRatePercent(input.ratePercent);
      }
      version.updatedBy = this.tenantContext.getAccountId() ?? null;
      const saved = await repo.save(version);
      await this.writeAudit(
        manager,
        'hsn_sac_rate_override_versions',
        saved.id,
        'update',
        before,
        this.versionSnapshot(saved),
      );
      return this.toVersionDto(saved);
    });
  }

  /**
   * Internal HSN/SAC-wise outward-supply summary by tax rate (Phase 8.3). Reads only the
   * invoice-line snapshots (`hsnSacCode`, `taxPercent`, taxable value, CGST/SGST/IGST amounts) —
   * never the live HSN/SAC catalog — so later rate changes or catalog deactivation cannot rewrite
   * history. Non-cancelled, non-soft-deleted invoices only; date bounds are inclusive and compare
   * against the invoice creation date in India (Asia/Kolkata), consistent with GST business dates.
   * Invoice-header totals for the same range are returned alongside for reconciliation.
   */
  async getGstSummary(from?: string, to?: string): Promise<GstSummaryReportDto> {
    return this.tenantConnection.runInTenantSchema(async (manager) => {
      const dateFilter = `
           AND ($1::date IS NULL OR (i."createdAt" AT TIME ZONE 'Asia/Kolkata')::date >= $1::date)
           AND ($2::date IS NULL OR (i."createdAt" AT TIME ZONE 'Asia/Kolkata')::date <= $2::date)`;
      const rawRows: {
        hsnSacCode: string;
        taxPercent: string;
        taxableAmount: string;
        cgstAmount: string;
        sgstAmount: string;
        igstAmount: string;
        invoiceCount: number | string;
      }[] = await manager.query(
        `SELECT
           COALESCE(NULLIF(TRIM(ii."hsnSacCode"), ''), 'UNSPECIFIED') AS "hsnSacCode",
           ii."taxPercent"::numeric AS "taxPercent",
           COALESCE(SUM(ROUND(ii.quantity * ii."unitPrice", 2) - ii."discountAmount"), 0)::numeric AS "taxableAmount",
           COALESCE(SUM(ii."cgstAmount"), 0)::numeric AS "cgstAmount",
           COALESCE(SUM(ii."sgstAmount"), 0)::numeric AS "sgstAmount",
           COALESCE(SUM(ii."igstAmount"), 0)::numeric AS "igstAmount",
           COUNT(DISTINCT i.id)::int AS "invoiceCount"
         FROM invoice_items ii
         JOIN invoices i ON i.id = ii."invoiceId"
         WHERE i.status != 'Cancelled'
           AND i."deletedAt" IS NULL
${dateFilter}
         GROUP BY COALESCE(NULLIF(TRIM(ii."hsnSacCode"), ''), 'UNSPECIFIED'), ii."taxPercent"::numeric
         ORDER BY "hsnSacCode" ASC, "taxPercent" ASC`,
        [from ?? null, to ?? null],
      );

      let totalTaxable = 0;
      let totalCgst = 0;
      let totalSgst = 0;
      let totalIgst = 0;

      const rows: GstSummaryRowDto[] = rawRows.map((row) => {
        const taxableAmount = roundMoney(Number(row.taxableAmount));
        const cgstAmount = roundMoney(Number(row.cgstAmount));
        const sgstAmount = roundMoney(Number(row.sgstAmount));
        const igstAmount = roundMoney(Number(row.igstAmount));
        const totalTaxAmount = roundMoney(cgstAmount + sgstAmount + igstAmount);

        totalTaxable = roundMoney(totalTaxable + taxableAmount);
        totalCgst = roundMoney(totalCgst + cgstAmount);
        totalSgst = roundMoney(totalSgst + sgstAmount);
        totalIgst = roundMoney(totalIgst + igstAmount);

        return {
          hsnSacCode: row.hsnSacCode,
          taxPercent: Number(row.taxPercent),
          taxableAmount,
          cgstAmount,
          sgstAmount,
          igstAmount,
          totalTaxAmount,
          invoiceCount: Number(row.invoiceCount),
        };
      });

      const rawInvoiceTotals: {
        invoiceCount: number | string;
        taxableAmount: string;
        taxAmount: string;
        totalAmount: string;
      }[] = await manager.query(
        `SELECT
           COUNT(*)::int AS "invoiceCount",
           COALESCE(SUM(i."taxableAmount"), 0)::numeric AS "taxableAmount",
           COALESCE(SUM(i."taxAmount"), 0)::numeric AS "taxAmount",
           COALESCE(SUM(i."totalAmount"), 0)::numeric AS "totalAmount"
         FROM invoices i
         WHERE i.status != 'Cancelled'
           AND i."deletedAt" IS NULL
${dateFilter}`,
        [from ?? null, to ?? null],
      );
      const invoiceTotalsRow = rawInvoiceTotals[0];

      const totals: GstSummaryTotalsDto = {
        taxableAmount: totalTaxable,
        cgstAmount: totalCgst,
        sgstAmount: totalSgst,
        igstAmount: totalIgst,
        totalTaxAmount: roundMoney(totalCgst + totalSgst + totalIgst),
      };

      return {
        from: from ?? null,
        to: to ?? null,
        rows,
        totals,
        invoiceTotals: {
          invoiceCount: Number(invoiceTotalsRow?.invoiceCount ?? 0),
          taxableAmount: roundMoney(Number(invoiceTotalsRow?.taxableAmount ?? 0)),
          taxAmount: roundMoney(Number(invoiceTotalsRow?.taxAmount ?? 0)),
          totalAmount: roundMoney(Number(invoiceTotalsRow?.totalAmount ?? 0)),
        },
      };
    });
  }

  private async writeAudit(
    manager: EntityManager,
    tableName: string,
    recordId: string,
    action: 'create' | 'update',
    before: unknown,
    after: unknown,
  ): Promise<void> {
    const repo = manager.getRepository(AuditRecord);
    const diff = buildAuditDiff(
      HsnSacRateOverride,
      (before as Record<string, unknown> | null) ?? null,
      (after as Record<string, unknown> | null) ?? null,
    );
    await repo.save(
      repo.create({
        tableName,
        recordId,
        action,
        changedByAccountId: this.tenantContext.getAccountId() ?? null,
        correlationId: this.tenantContext.getCorrelationId() ?? null,
        diff: diff.length > 0 ? diff : [{ field: '_snapshot', before: before ?? null, after: after ?? null }],
        occurredAt: new Date(),
      }),
    );
  }

  private entrySnapshot(entry: HsnSacRateOverride): EntrySnapshot {
    return {
      code: entry.code,
      description: entry.description,
      category: entry.category,
      isActive: entry.isActive,
    };
  }

  private versionSnapshot(version: HsnSacRateOverrideVersion): VersionSnapshot {
    return {
      overrideId: version.overrideId,
      ratePercent: Number(version.ratePercent),
      effectiveFrom: version.effectiveFrom,
    };
  }

  private toEntryDto(
    entry: HsnSacRateOverride,
    versions: HsnSacRateOverrideVersion[],
  ): HsnSacOverrideEntryResponseDto {
    const ordered = versions
      .filter((version) => version.overrideId === entry.id)
      .slice()
      .sort((a, b) => a.effectiveFrom.localeCompare(b.effectiveFrom));
    const today = todayInIndia();
    let current: HsnSacRateOverrideVersion | null = null;
    for (const version of ordered) {
      if (version.effectiveFrom <= today) {
        current = version;
      }
    }
    // Legacy flat response must always carry a rate: when only future-dated versions exist, show
    // the next scheduled one (its effectiveFrom makes clear it is not in force yet).
    const shown = current ?? ordered[ordered.length - 1] ?? null;
    return {
      id: entry.id,
      code: entry.code,
      description: entry.description,
      ratePercent: shown ? Number(shown.ratePercent) : 0,
      category: entry.category,
      isActive: entry.isActive,
      effectiveFrom: shown ? shown.effectiveFrom : '',
      createdAt: iso(entry.createdAt),
      updatedAt: iso(entry.updatedAt),
    };
  }

  private toVersionDto(version: HsnSacRateOverrideVersion): HsnSacOverrideVersionResponseDto {
    return {
      id: version.id,
      overrideId: version.overrideId,
      ratePercent: Number(version.ratePercent),
      effectiveFrom: version.effectiveFrom,
      editable: version.effectiveFrom >= todayInIndia(),
      createdAt: iso(version.createdAt),
      createdBy: version.createdBy ?? null,
      updatedAt: iso(version.updatedAt),
      updatedBy: version.updatedBy ?? null,
    };
  }
}
