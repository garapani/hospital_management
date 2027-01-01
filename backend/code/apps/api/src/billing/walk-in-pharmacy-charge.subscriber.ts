import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import {
  DataSource,
  EntitySubscriberInterface,
  InsertEvent,
  UpdateEvent,
} from 'typeorm';
import { InvoicesService } from './invoices.service.js';

/**
 * Walk-in pharmacy sale charge capture: a walk-in sale is its own billing event (there is no
 * `order_items` row for ChargeCaptureSubscriber to key off), so billing reacts to the
 * `pharmacy_dispensings` row instead of pharmacy calling into billing. This inverts the old
 * pharmacy -> billing edge (Dev Standards §160); table-name filtering keeps it boundary-clean
 * without importing the pharmacy entity — the same shape as ChargeCaptureSubscriber and
 * FractionReversalSubscriber.
 *
 * Insert of a Dispensed walk-in row (orderItemId null) -> capture the sale's charge; transition
 * to Reversed -> void that charge. Fail-loud by design: both calls use `event.manager`, so they
 * run inside the sale/reversal transaction and a pricing or paid-invoice conflict aborts the
 * whole operation rather than leaving stock and billing out of step (matching the pre-refactor
 * inline calls, which had the same transaction and failure semantics).
 */
@Injectable()
export class WalkInPharmacyChargeSubscriber
  implements EntitySubscriberInterface, OnModuleInit
{
  private readonly logger = new Logger(WalkInPharmacyChargeSubscriber.name);

  constructor(
    private readonly dataSource: DataSource,
    private readonly invoicesService: InvoicesService,
  ) {}

  onModuleInit(): void {
    this.dataSource.subscribers.push(this);
  }

  async afterInsert(
    event: InsertEvent<Record<string, unknown>>,
  ): Promise<void> {
    if (event.metadata.tableName !== 'pharmacy_dispensings') {
      return;
    }
    const item = event.entity as Record<string, unknown> | null;
    if (!item || item.orderItemId || item.status !== 'Dispensed') {
      return;
    }
    try {
      await this.invoicesService.captureChargeForWalkInPharmacySale(
        event.manager,
        {
          patientId: String(item.patientId),
          dispensingId: String(item.id),
          inventoryItemId: String(item.inventoryItemId),
          quantity: Number(item.quantity),
          completedBy:
            typeof item.dispensedBy === 'string' ? item.dispensedBy : undefined,
        },
      );
    } catch (error) {
      this.logger.error(
        `Walk-in sale charge capture failed for dispensing ${String(item.id)}: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
      throw error;
    }
  }

  async afterUpdate(
    event: UpdateEvent<Record<string, unknown>>,
  ): Promise<void> {
    if (event.metadata.tableName !== 'pharmacy_dispensings') {
      return;
    }
    const item = event.entity as Record<string, unknown> | null;
    const previous = event.databaseEntity as Record<string, unknown> | null;
    if (
      !item ||
      item.orderItemId ||
      item.status !== 'Reversed' ||
      previous?.status === 'Reversed'
    ) {
      return;
    }
    try {
      await this.invoicesService.voidWalkInPharmacySaleCharge(
        event.manager,
        String(item.id),
      );
    } catch (error) {
      this.logger.error(
        `Walk-in sale charge void failed for dispensing ${String(item.id)}: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
      throw error;
    }
  }
}
