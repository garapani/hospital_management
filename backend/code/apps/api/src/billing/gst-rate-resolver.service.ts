import { Injectable } from '@nestjs/common';
import { TenantConnectionService } from '../database/tenant-connection.service.js';
import { normalizeDateOnly, todayInIndia } from './gst-date.util.js';
import {
  resolveEffectiveGstRate,
  type ResolvedGstRate,
} from './gst-rate-resolver.util.js';

/**
 * Tenant-context wrapper around the pure effective-date resolver. The invoice service calls the
 * pure util directly with its own transaction manager; this injectable is for controllers/other
 * services (item 8.2 auto-capture is expected to use it too) that need the same precedence
 * without already holding a manager.
 */
@Injectable()
export class GstRateResolverService {
  constructor(private readonly tenantConnection: TenantConnectionService) {}

  async resolveForDate(rawCode: string, effectiveOn?: string): Promise<ResolvedGstRate | null> {
    const date = effectiveOn ? normalizeDateOnly(effectiveOn) : todayInIndia();
    return this.tenantConnection.runInTenantSchema((manager) =>
      resolveEffectiveGstRate(manager, rawCode, date),
    );
  }
}
