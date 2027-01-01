import { BadRequestException, Injectable } from '@nestjs/common';
import { EntityManager } from 'typeorm';
import { TenantContextService } from '@hospital/tenant-context';
import { TenantConnectionService } from '../database/tenant-connection.service.js';
import { AuditRecord } from '../audit/entities/audit-record.entity.js';
import {
  MAX_RETENTION_DAYS,
  MAX_RETENTION_NOTES_LENGTH,
  RETENTION_CATEGORIES,
  RetentionPolicy,
  type RetentionCategory,
} from './entities/retention-policy.entity.js';

/**
 * Maximum number of candidate records surfaced (and flagged in the audit record) per category.
 * The total candidate count is always the exact count; this only bounds the response payload.
 */
export const MAX_FLAGGED_CANDIDATE_SAMPLES = 50;

interface RetentionCandidateSource {
  readonly table: string;
  readonly dateColumn: string;
}

/**
 * Technical category -> tenant table mapping used by the dry-run evaluator. Table/column names
 * come only from this internal constant (never from request input). A record is a candidate when
 * its `createdAt` is strictly older than `evaluatedAt - retentionDays`. Soft-deleted rows are
 * included because they still occupy tenant storage until a separate, explicitly approved
 * retention action exists; nothing here deletes or mutates any domain record.
 *
 * The category buckets mirror `india-compliance-roadmap.md` row #3's data domains. Clinical
 * includes the encounter record tables (notes, diagnoses, prescriptions) plus vitals and triage.
 */
const RETENTION_CATEGORY_SOURCES: Record<
  RetentionCategory,
  readonly RetentionCandidateSource[]
> = {
  Patients: [{ table: 'patients', dateColumn: 'createdAt' }],
  Clinical: [
    { table: 'clinical_notes', dateColumn: 'createdAt' },
    { table: 'diagnoses', dateColumn: 'createdAt' },
    { table: 'prescriptions', dateColumn: 'createdAt' },
    { table: 'vitals', dateColumn: 'createdAt' },
    { table: 'triage_entries', dateColumn: 'createdAt' },
  ],
  Billing: [{ table: 'invoices', dateColumn: 'createdAt' }],
  Lab: [{ table: 'lab_requisitions', dateColumn: 'createdAt' }],
  Radiology: [{ table: 'radiology_requisitions', dateColumn: 'createdAt' }],
};

export interface UpsertRetentionPolicyInput {
  enabled: boolean;
  retentionDays?: number | null;
  notes?: string | null;
}

export interface RetentionPolicyView {
  id: string | null;
  category: RetentionCategory;
  configured: boolean;
  enabled: boolean;
  retentionDays: number | null;
  notes: string | null;
  updatedBy: string | null;
  updatedAt: Date | null;
}

export interface RetentionCandidateTableResult {
  table: string;
  candidateCount: number;
}

export interface FlaggedRetentionCandidate {
  table: string;
  id: string;
}

export interface RetentionPolicyEvaluationItem {
  category: RetentionCategory;
  configured: boolean;
  enabled: boolean;
  retentionDays: number | null;
  cutoff: Date | null;
  evaluated: boolean;
  candidateCount: number;
  tables: RetentionCandidateTableResult[];
  flaggedCandidates: FlaggedRetentionCandidate[];
  candidatesTruncated: boolean;
  auditRecordId: string | null;
}

export interface RetentionEvaluationResult {
  dryRun: boolean;
  deletionsPerformed: number;
  evaluatedAt: Date;
  policies: RetentionPolicyEvaluationItem[];
}

/**
 * Tenant-level DPDP retention-policy configuration and dry-run candidate evaluation (Phase 8.6).
 *
 * Safety contract:
 *  - Policies are admin settings per data category; no row is seeded, every category defaults to
 *    disabled, and no statutory duration is hard-coded. Enabling a category requires a positive
 *    `retentionDays` supplied by the admin.
 *  - Evaluation is strictly read-only on domain data: it only SELECTs counts/ids older than the
 *    policy cutoff and writes an `audit_records` flag row describing the evaluation. It never
 *    issues UPDATE/DELETE/TRUNCATE against patients, clinical, billing, lab or radiology tables.
 *  - The response always reports `dryRun: true` and `deletionsPerformed: 0`.
 *  - There is no delete API for policies; updates are audit-visible through `AuditableEntity`
 *    plus the explicit evaluation flag rows.
 */
@Injectable()
export class RetentionService {
  constructor(
    private readonly tenantConnection: TenantConnectionService,
    private readonly tenantContext: TenantContextService,
  ) {}

  async listPolicies(): Promise<RetentionPolicyView[]> {
    return this.tenantConnection.runInTenantSchema(async (manager) => {
      const rows = await manager.getRepository(RetentionPolicy).find();
      const byCategory = new Map(rows.map((row) => [row.category, row]));
      return RETENTION_CATEGORIES.map((category) => {
        const row = byCategory.get(category);
        return row
          ? this.toPolicyView(row)
          : this.unconfiguredPolicyView(category);
      });
    });
  }

  async upsertPolicy(
    categoryInput: string,
    input: UpsertRetentionPolicyInput,
  ): Promise<RetentionPolicyView> {
    const category = this.requireCategory(categoryInput);
    if (typeof input.enabled !== 'boolean') {
      throw new BadRequestException('enabled must be a boolean');
    }
    const enabled = input.enabled;
    const retentionDays = this.normalizeRetentionDays(input.retentionDays);
    if (enabled && retentionDays === null) {
      throw new BadRequestException(
        'retentionDays is required when enabled is true',
      );
    }
    const notes = this.normalizeNotes(input.notes);

    return this.tenantConnection.runInTenantSchema(async (manager) => {
      const repository = manager.getRepository(RetentionPolicy);
      let policy = await repository.findOne({ where: { category } });
      if (!policy) {
        policy = repository.create({
          category,
          enabled,
          retentionDays,
          notes,
        });
      } else {
        policy.enabled = enabled;
        policy.retentionDays = retentionDays;
        policy.notes = notes;
      }
      return this.toPolicyView(await repository.save(policy));
    });
  }

  /**
   * Dry-run evaluation for every category. Enabled policies are evaluated against their exact
   * cutoff; disabled/unconfigured categories are reported as not evaluated. For each evaluated
   * policy the candidates are flagged in a same-transaction `audit_records` row. No domain row is
   * modified or deleted.
   */
  async evaluate(actorFallback?: string): Promise<RetentionEvaluationResult> {
    const evaluatedAt = new Date();
    return this.tenantConnection.runInTenantSchema(async (manager) => {
      const rows = await manager.getRepository(RetentionPolicy).find();
      const byCategory = new Map(rows.map((row) => [row.category, row]));
      const policies: RetentionPolicyEvaluationItem[] = [];

      for (const category of RETENTION_CATEGORIES) {
        const row = byCategory.get(category);
        const item: RetentionPolicyEvaluationItem = {
          category,
          configured: row !== undefined,
          enabled: row?.enabled === true,
          retentionDays: row?.retentionDays ?? null,
          cutoff: null,
          evaluated: false,
          candidateCount: 0,
          tables: [],
          flaggedCandidates: [],
          candidatesTruncated: false,
          auditRecordId: null,
        };
        if (!row || !item.enabled || item.retentionDays === null) {
          policies.push(item);
          continue;
        }

        const cutoff = new Date(
          evaluatedAt.getTime() - item.retentionDays * 86_400_000,
        );
        item.cutoff = cutoff;
        item.evaluated = true;
        const sources = RETENTION_CATEGORY_SOURCES[category];
        let totalCandidates = 0;

        for (const source of sources) {
          const countRows: { count: string }[] = await manager.query(
            `SELECT count(*)::text AS count FROM "${source.table}" WHERE "${source.dateColumn}" < $1`,
            [cutoff],
          );
          const tableCount = Number(countRows[0]?.count ?? '0');
          item.tables.push({
            table: source.table,
            candidateCount: tableCount,
          });
          totalCandidates += tableCount;

          const remaining =
            MAX_FLAGGED_CANDIDATE_SAMPLES - item.flaggedCandidates.length;
          if (remaining > 0 && tableCount > 0) {
            const idRows: { id: string }[] = await manager.query(
              `SELECT id FROM "${source.table}" WHERE "${source.dateColumn}" < $1 ORDER BY "${source.dateColumn}" ASC, id ASC LIMIT $2`,
              [cutoff, remaining],
            );
            for (const idRow of idRows) {
              item.flaggedCandidates.push({
                table: source.table,
                id: idRow.id,
              });
            }
          }
        }

        item.candidateCount = totalCandidates;
        item.candidatesTruncated =
          totalCandidates > item.flaggedCandidates.length;
        item.auditRecordId = await this.writeEvaluationAudit(
          manager,
          item,
          row,
          evaluatedAt,
          actorFallback,
        );
        policies.push(item);
      }

      return {
        dryRun: true,
        deletionsPerformed: 0,
        evaluatedAt,
        policies,
      };
    });
  }

  private async writeEvaluationAudit(
    manager: EntityManager,
    item: RetentionPolicyEvaluationItem,
    policy: RetentionPolicy,
    evaluatedAt: Date,
    actorFallback?: string,
  ): Promise<string> {
    const actor = this.resolveActor(actorFallback);
    const repository = manager.getRepository(AuditRecord);
    const saved = await repository.save(
      repository.create({
        tableName: 'retention_policies',
        recordId: policy.id,
        action: 'read',
        changedByAccountId: actor,
        correlationId: this.tenantContext.getCorrelationId() ?? null,
        diff: [
          {
            field: 'retentionEvaluation',
            before: null,
            after: {
              category: item.category,
              policyId: policy.id,
              evaluatedAt: evaluatedAt.toISOString(),
              retentionDays: item.retentionDays,
              cutoff: item.cutoff?.toISOString() ?? null,
              candidateCount: item.candidateCount,
              tables: item.tables,
              flaggedCandidates: item.flaggedCandidates,
              candidatesTruncated: item.candidatesTruncated,
            },
          },
        ],
        occurredAt: evaluatedAt,
      }),
    );
    return saved.id;
  }

  private toPolicyView(row: RetentionPolicy): RetentionPolicyView {
    return {
      id: row.id,
      category: row.category,
      configured: true,
      enabled: row.enabled,
      retentionDays: row.retentionDays,
      notes: row.notes,
      updatedBy: row.updatedBy,
      updatedAt: row.updatedAt,
    };
  }

  private unconfiguredPolicyView(
    category: RetentionCategory,
  ): RetentionPolicyView {
    return {
      id: null,
      category,
      configured: false,
      enabled: false,
      retentionDays: null,
      notes: null,
      updatedBy: null,
      updatedAt: null,
    };
  }

  private requireCategory(value: unknown): RetentionCategory {
    if (
      typeof value !== 'string' ||
      !(RETENTION_CATEGORIES as readonly string[]).includes(value)
    ) {
      throw new BadRequestException(
        `category must be one of: ${RETENTION_CATEGORIES.join(', ')}`,
      );
    }
    return value as RetentionCategory;
  }

  private normalizeRetentionDays(value: unknown): number | null {
    if (value === undefined || value === null) return null;
    if (
      typeof value !== 'number' ||
      !Number.isInteger(value) ||
      value < 1 ||
      value > MAX_RETENTION_DAYS
    ) {
      throw new BadRequestException(
        `retentionDays must be an integer between 1 and ${MAX_RETENTION_DAYS}`,
      );
    }
    return value;
  }

  private normalizeNotes(value: unknown): string | null {
    if (value === undefined || value === null) return null;
    if (typeof value !== 'string') {
      throw new BadRequestException('notes must be a string');
    }
    const trimmed = value.trim();
    if (trimmed.length === 0) return null;
    if (trimmed.length > MAX_RETENTION_NOTES_LENGTH) {
      throw new BadRequestException(
        `notes must be at most ${MAX_RETENTION_NOTES_LENGTH} characters`,
      );
    }
    return trimmed;
  }

  private resolveActor(fallback?: string): string {
    const actor = this.tenantContext.getAccountId() ?? fallback;
    if (typeof actor !== 'string' || actor.trim().length === 0) {
      throw new BadRequestException(
        'An authenticated actor is required to evaluate retention policies',
      );
    }
    return actor;
  }
}
