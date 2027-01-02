import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { TenantContextService } from '@hospital/tenant-context';
import { HsnSacCatalog, type HsnSacCategory } from './entities/hsn-sac-catalog.entity.js';
import { HsnSacRateVersion } from './entities/hsn-sac-rate-version.entity.js';
import { HsnSacRateAudit } from './entities/hsn-sac-rate-audit.entity.js';
import { normalizeDateOnly, todayInIndia } from './gst-date.util.js';
import { normalizeHsnSacCode } from './gst-rate-resolver.util.js';
import type { HsnSacCatalogEntryResponseDto } from './dto/hsn-sac-catalog-entry-response.dto.js';
import type { HsnSacRateVersionResponseDto } from './dto/hsn-sac-rate-version-response.dto.js';
import type { HsnSacCatalogHistoryResponseDto } from './dto/hsn-sac-catalog-history-response.dto.js';

export interface CreatePlatformCatalogEntryInput {
  code: string;
  description: string;
  category: HsnSacCategory;
  ratePercent: number;
  effectiveFrom: string;
}

export interface UpdatePlatformCatalogEntryInput {
  description?: string;
  category?: HsnSacCategory;
  isActive?: boolean;
}

export interface CreatePlatformRateVersionInput {
  ratePercent: number;
  effectiveFrom: string;
}

export interface UpdatePlatformRateVersionInput {
  ratePercent?: number;
  effectiveFrom?: string;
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

interface CatalogSnapshot {
  code: string;
  description: string;
  category: HsnSacCategory;
  isActive: boolean;
}

interface VersionSnapshot {
  catalogId: string;
  ratePercent: number;
  effectiveFrom: string;
}

/**
 * Platform-global HSN/SAC template library governance. The template identity (`hsn_sac_catalog`)
 * and its effective-dated rate versions (`hsn_sac_rate_versions`) live in the public schema and
 * are writable only through this service, which the Super-Admin-only controller exposes.
 *
 * These entries are advisory reference data (Tech Lead decision 2027-01-02): nothing here applies
 * to an invoice until a tenant explicitly imports the code through
 * `HsnSacTaxRatesService.importTemplates`, which copies the entry and every version into the
 * tenant's own catalog. Invoicing resolves only the tenant catalog.
 *
 * Every mutation runs in one transaction and appends a `hsn_sac_rate_audit_log` row with the
 * actor, correlation id and before/after snapshot. Versions whose `effectiveFrom` is before
 * today's India business date are immutable history: only the current day's or future-dated
 * versions can be edited (a past change is made by adding a new version from today forward).
 */
@Injectable()
export class HsnSacCatalogService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly tenantContext: TenantContextService,
  ) {}

  async list(effectiveOn?: string): Promise<HsnSacCatalogEntryResponseDto[]> {
    const date = effectiveOn ? normalizeDateOnly(effectiveOn) : todayInIndia();
    const entries = await this.dataSource
      .getRepository(HsnSacCatalog)
      .find({ order: { code: 'ASC' } });
    const versions = await this.dataSource
      .getRepository(HsnSacRateVersion)
      .find({ order: { catalogId: 'ASC', effectiveFrom: 'ASC' } });
    return entries.map((entry) =>
      this.toEntryDto(entry, this.effectiveVersion(entry.id, versions, date)),
    );
  }

  async getHistory(id: string): Promise<HsnSacCatalogHistoryResponseDto> {
    const entry = await this.dataSource.getRepository(HsnSacCatalog).findOne({ where: { id } });
    if (!entry) {
      throw new NotFoundException(`HSN/SAC catalog entry ${id} not found`);
    }
    const versions = await this.dataSource
      .getRepository(HsnSacRateVersion)
      .find({ where: { catalogId: id }, order: { effectiveFrom: 'ASC' } });
    const audit = await this.dataSource
      .getRepository(HsnSacRateAudit)
      .find({ where: { catalogId: id }, order: { occurredAt: 'DESC' } });
    const effective = this.effectiveVersion(id, versions, todayInIndia());
    return {
      entry: this.toEntryDto(entry, effective),
      versions: versions.map((version) => this.toVersionDto(version)),
      auditTrail: audit.map((row) => ({
        id: row.id,
        action: row.action,
        versionId: row.versionId,
        actorAccountId: row.actorAccountId,
        correlationId: row.correlationId,
        before: row.before ?? null,
        after: row.after ?? null,
        occurredAt: iso(row.occurredAt),
      })),
    };
  }

  async createEntry(input: CreatePlatformCatalogEntryInput): Promise<HsnSacCatalogEntryResponseDto> {
    const code = normalizeHsnSacCode(input.code);
    if (!code) {
      throw new BadRequestException('code is required');
    }
    const description = input.description.trim();
    if (!description) {
      throw new BadRequestException('description is required');
    }
    const ratePercent = validateRatePercent(input.ratePercent);
    const effectiveFrom = normalizeDateOnly(input.effectiveFrom);

    return this.dataSource.transaction(async (manager) => {
      const catalogRepo = manager.getRepository(HsnSacCatalog);
      const existing = await catalogRepo.findOne({ where: { code } });
      if (existing) {
        throw new ConflictException(`HSN/SAC catalog code "${code}" already exists`);
      }
      const actor = this.tenantContext.getAccountId() ?? null;
      const entry = await catalogRepo.save(
        catalogRepo.create({
          code,
          description,
          category: input.category,
          isActive: true,
          createdBy: actor,
          updatedBy: actor,
        }),
      );
      const versionRepo = manager.getRepository(HsnSacRateVersion);
      const version = await versionRepo.save(
        versionRepo.create({
          catalogId: entry.id,
          ratePercent,
          effectiveFrom,
          createdBy: actor,
          updatedBy: actor,
        }),
      );
      await this.audit(manager, entry.id, null, 'catalog.create', null, this.entrySnapshot(entry));
      await this.audit(manager, entry.id, version.id, 'version.create', null, this.versionSnapshot(version));
      return this.toEntryDto(entry, version);
    });
  }

  async updateEntry(
    id: string,
    input: UpdatePlatformCatalogEntryInput,
  ): Promise<HsnSacCatalogEntryResponseDto> {
    return this.dataSource.transaction(async (manager) => {
      const repo = manager.getRepository(HsnSacCatalog);
      const entry = await repo.findOne({ where: { id }, lock: { mode: 'pessimistic_write' } });
      if (!entry) {
        throw new NotFoundException(`HSN/SAC catalog entry ${id} not found`);
      }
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
      const changed = JSON.stringify(before) !== JSON.stringify(this.entrySnapshot(entry));
      if (changed) {
        entry.updatedBy = this.tenantContext.getAccountId() ?? null;
        await repo.save(entry);
        await this.audit(manager, entry.id, null, 'catalog.update', before, this.entrySnapshot(entry));
      }
      const versions = await manager
        .getRepository(HsnSacRateVersion)
        .find({ where: { catalogId: id }, order: { effectiveFrom: 'ASC' } });
      return this.toEntryDto(entry, this.effectiveVersion(id, versions, todayInIndia()));
    });
  }

  async addVersion(
    id: string,
    input: CreatePlatformRateVersionInput,
  ): Promise<HsnSacRateVersionResponseDto> {
    const ratePercent = validateRatePercent(input.ratePercent);
    const effectiveFrom = normalizeDateOnly(input.effectiveFrom);
    const today = todayInIndia();
    if (effectiveFrom < today) {
      throw new BadRequestException(
        `effectiveFrom ${effectiveFrom} is in the past; new versions must be effective today or later`,
      );
    }
    return this.dataSource.transaction(async (manager) => {
      const entry = await this.lockEntry(manager, id);
      const repo = manager.getRepository(HsnSacRateVersion);
      const duplicate = await repo.findOne({ where: { catalogId: id, effectiveFrom } });
      if (duplicate) {
        throw new ConflictException(
          `HSN/SAC catalog code "${entry.code}" already has a rate version effective ${effectiveFrom}`,
        );
      }
      const actor = this.tenantContext.getAccountId() ?? null;
      const version = await repo.save(
        repo.create({
          catalogId: id,
          ratePercent,
          effectiveFrom,
          createdBy: actor,
          updatedBy: actor,
        }),
      );
      await this.audit(manager, id, version.id, 'version.create', null, this.versionSnapshot(version));
      return this.toVersionDto(version);
    });
  }

  async updateVersion(
    id: string,
    versionId: string,
    input: UpdatePlatformRateVersionInput,
  ): Promise<HsnSacRateVersionResponseDto> {
    if (input.ratePercent === undefined && input.effectiveFrom === undefined) {
      throw new BadRequestException('At least one of ratePercent or effectiveFrom must be provided');
    }
    const today = todayInIndia();
    return this.dataSource.transaction(async (manager) => {
      await this.lockEntry(manager, id);
      const repo = manager.getRepository(HsnSacRateVersion);
      const version = await repo.findOne({ where: { id: versionId, catalogId: id } });
      if (!version) {
        throw new NotFoundException(`Rate version ${versionId} not found for catalog entry ${id}`);
      }
      if (version.effectiveFrom < today) {
        throw new ConflictException(
          `Rate version effective ${version.effectiveFrom} is historical and immutable; add a new version from today instead`,
        );
      }
      const before = this.versionSnapshot(version);
      const nextEffectiveFrom =
        input.effectiveFrom !== undefined
          ? normalizeDateOnly(input.effectiveFrom)
          : version.effectiveFrom;
      if (nextEffectiveFrom < today) {
        throw new BadRequestException(
          `effectiveFrom ${nextEffectiveFrom} is in the past; editable versions must stay effective today or later`,
        );
      }
      if (nextEffectiveFrom !== version.effectiveFrom) {
        const duplicate = await repo.findOne({ where: { catalogId: id, effectiveFrom: nextEffectiveFrom } });
        if (duplicate) {
          throw new ConflictException(
            `Catalog entry already has a rate version effective ${nextEffectiveFrom}`,
          );
        }
        version.effectiveFrom = nextEffectiveFrom;
      }
      if (input.ratePercent !== undefined) {
        version.ratePercent = validateRatePercent(input.ratePercent);
      }
      version.updatedBy = this.tenantContext.getAccountId() ?? null;
      const saved = await repo.save(version);
      await this.audit(manager, id, saved.id, 'version.update', before, this.versionSnapshot(saved));
      return this.toVersionDto(saved);
    });
  }

  private async lockEntry(manager: EntityManager, id: string): Promise<HsnSacCatalog> {
    const entry = await manager
      .getRepository(HsnSacCatalog)
      .findOne({ where: { id }, lock: { mode: 'pessimistic_write' } });
    if (!entry) {
      throw new NotFoundException(`HSN/SAC catalog entry ${id} not found`);
    }
    return entry;
  }

  private async audit(
    manager: EntityManager,
    catalogId: string,
    versionId: string | null,
    action: string,
    before: unknown,
    after: unknown,
  ): Promise<void> {
    const repo = manager.getRepository(HsnSacRateAudit);
    await repo.save(
      repo.create({
        catalogId,
        versionId,
        action,
        actorAccountId: this.tenantContext.getAccountId() ?? null,
        correlationId: this.tenantContext.getCorrelationId() ?? null,
        before: before ?? null,
        after: after ?? null,
      }),
    );
  }

  private entrySnapshot(entry: HsnSacCatalog): CatalogSnapshot {
    return {
      code: entry.code,
      description: entry.description,
      category: entry.category,
      isActive: entry.isActive,
    };
  }

  private versionSnapshot(version: HsnSacRateVersion): VersionSnapshot {
    return {
      catalogId: version.catalogId,
      ratePercent: Number(version.ratePercent),
      effectiveFrom: version.effectiveFrom,
    };
  }

  private effectiveVersion(
    catalogId: string,
    versions: HsnSacRateVersion[],
    date: string,
  ): HsnSacRateVersion | null {
    let effective: HsnSacRateVersion | null = null;
    for (const version of versions) {
      if (version.catalogId !== catalogId) continue;
      if (version.effectiveFrom <= date) {
        effective = version;
      }
    }
    return effective;
  }

  private toEntryDto(
    entry: HsnSacCatalog,
    effective: HsnSacRateVersion | null,
  ): HsnSacCatalogEntryResponseDto {
    return {
      id: entry.id,
      code: entry.code,
      description: entry.description,
      category: entry.category,
      isActive: entry.isActive,
      effectiveRatePercent: effective ? Number(effective.ratePercent) : null,
      effectiveFrom: effective ? effective.effectiveFrom : null,
      createdAt: iso(entry.createdAt),
      updatedAt: iso(entry.updatedAt),
    };
  }

  private toVersionDto(version: HsnSacRateVersion): HsnSacRateVersionResponseDto {
    return {
      id: version.id,
      catalogId: version.catalogId,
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
