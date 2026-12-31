import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { TenantConnectionService } from '../database/tenant-connection.service.js';
import { TenantContextService } from '@hospital/tenant-context';
import { HsnSacCategory, HsnSacTaxRate } from './entities/hsn-sac-tax-rate.entity.js';
import { roundMoney } from './money.util.js';

export interface CreateHsnSacTaxRateInput {
  code: string;
  description: string;
  ratePercent: number;
  category: HsnSacCategory;
}

export interface UpdateHsnSacTaxRateInput {
  description?: string;
  ratePercent?: number;
  category?: HsnSacCategory;
  isActive?: boolean;
}

export interface GstSummaryRow {
  hsnSacCode: string;
  taxPercent: number;
  taxableAmount: number;
  cgstAmount: number;
  sgstAmount: number;
  igstAmount: number;
  totalTaxAmount: number;
}

export interface GstSummaryReport {
  from: string | null;
  to: string | null;
  rows: GstSummaryRow[];
  totals: {
    taxableAmount: number;
    cgstAmount: number;
    sgstAmount: number;
    igstAmount: number;
    totalTaxAmount: number;
  };
}

@Injectable()
export class HsnSacTaxRatesService {
  constructor(
    private readonly tenantConnection: TenantConnectionService,
    private readonly tenantContext: TenantContextService,
  ) {}

  async list(): Promise<HsnSacTaxRate[]> {
    return this.tenantConnection.runInTenantSchema((manager) =>
      manager.getRepository(HsnSacTaxRate).find({ order: { code: 'ASC' } }),
    );
  }

  async create(input: CreateHsnSacTaxRateInput): Promise<HsnSacTaxRate> {
    const code = input.code.trim().toUpperCase();
    return this.tenantConnection.runInTenantSchema(async (manager) => {
      const repo = manager.getRepository(HsnSacTaxRate);
      const existing = await repo.findOne({ where: { code } });
      if (existing) {
        throw new ConflictException(`HSN/SAC tax rate code "${code}" already exists`);
      }
      return repo.save(
        repo.create({
          code,
          description: input.description.trim(),
          ratePercent: input.ratePercent,
          category: input.category,
          isActive: true,
          createdBy: this.tenantContext.getAccountId() ?? 'system',
        }),
      );
    });
  }

  async update(id: string, input: UpdateHsnSacTaxRateInput): Promise<HsnSacTaxRate> {
    return this.tenantConnection.runInTenantSchema(async (manager) => {
      const repo = manager.getRepository(HsnSacTaxRate);
      const rate = await repo.findOne({ where: { id } });
      if (!rate) {
        throw new NotFoundException(`HSN/SAC tax rate ${id} not found`);
      }
      if (input.description !== undefined) rate.description = input.description.trim();
      if (input.ratePercent !== undefined) rate.ratePercent = input.ratePercent;
      if (input.category !== undefined) rate.category = input.category;
      if (input.isActive !== undefined) rate.isActive = input.isActive;
      rate.updatedBy = this.tenantContext.getAccountId() ?? null;
      return repo.save(rate);
    });
  }

  async getGstSummary(from?: string, to?: string): Promise<GstSummaryReport> {
    return this.tenantConnection.runInTenantSchema(async (manager) => {
      const rawRows: {
        hsnSacCode: string;
        taxPercent: string;
        taxableAmount: string;
        cgstAmount: string;
        sgstAmount: string;
        igstAmount: string;
      }[] = await manager.query(
        `SELECT
           COALESCE(NULLIF(TRIM(ii."hsnSacCode"), ''), 'UNSPECIFIED') AS "hsnSacCode",
           ii."taxPercent"::numeric AS "taxPercent",
           COALESCE(SUM(ii.quantity * ii."unitPrice" - ii."discountAmount"), 0)::numeric AS "taxableAmount",
           COALESCE(SUM(ii."cgstAmount"), 0)::numeric AS "cgstAmount",
           COALESCE(SUM(ii."sgstAmount"), 0)::numeric AS "sgstAmount",
           COALESCE(SUM(ii."igstAmount"), 0)::numeric AS "igstAmount"
         FROM invoice_items ii
         JOIN invoices i ON i.id = ii."invoiceId"
         WHERE i.status != 'Cancelled'
           AND i."deletedAt" IS NULL
           AND ii."deletedAt" IS NULL
           AND ($1::date IS NULL OR i."createdAt"::date >= $1::date)
           AND ($2::date IS NULL OR i."createdAt"::date <= $2::date)
         GROUP BY COALESCE(NULLIF(TRIM(ii."hsnSacCode"), ''), 'UNSPECIFIED'), ii."taxPercent"::numeric
         ORDER BY "hsnSacCode" ASC, "taxPercent" ASC`,
        [from ?? null, to ?? null],
      );

      let totalTaxable = 0;
      let totalCgst = 0;
      let totalSgst = 0;
      let totalIgst = 0;

      const rows: GstSummaryRow[] = rawRows.map((row) => {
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
        };
      });

      return {
        from: from ?? null,
        to: to ?? null,
        rows,
        totals: {
          taxableAmount: totalTaxable,
          cgstAmount: totalCgst,
          sgstAmount: totalSgst,
          igstAmount: totalIgst,
          totalTaxAmount: roundMoney(totalCgst + totalSgst + totalIgst),
        },
      };
    });
  }
}
