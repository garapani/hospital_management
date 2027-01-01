import { ForbiddenException, Injectable } from '@nestjs/common';
import { TenantConnectionService } from '../database/tenant-connection.service.js';
import { PatientConsent } from './entities/patient-consent.entity.js';
import { Patient } from './entities/patient.entity.js';

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * The marketing-send consent boundary hook (DPDP consent completeness, Phase 8.4).
 *
 * There is no outbound marketing/campaign sender in this codebase yet. This service is the
 * single gate any future sender MUST call before dispatching a marketing communication to a
 * patient: `assertMarketingSendAllowed(patientId)` throws `ForbiddenException` unless the
 * patient is active and has a current, granted `Marketing` consent row (granted, grantedAt set,
 * withdrawnAt null). `isMarketingSendAllowed(patientId)` is the non-throwing predicate for
 * batch/skip flows. Both fail closed: missing consent, a declined row, a withdrawn row, a
 * missing/deactivated patient, an unknown/malformed patient id, or no tenant context all deny.
 *
 * Reads run inside the tenant-role transaction, so one tenant can never see or act on another
 * tenant's consent row. The gate is read-only; consent state changes remain audited by the
 * generic audit trail on `patient_consents`.
 */
@Injectable()
export class MarketingConsentGuardService {
  constructor(private readonly tenantConnection: TenantConnectionService) {}

  async isMarketingSendAllowed(patientId: string): Promise<boolean> {
    if (!UUID_PATTERN.test(patientId)) return false;
    return this.tenantConnection.runInTenantSchema(async (manager) => {
      const consent = await manager.getRepository(PatientConsent).findOne({
        where: { patientId, consentType: 'Marketing' },
      });
      if (
        !consent ||
        !consent.granted ||
        consent.grantedAt === null ||
        consent.withdrawnAt !== null
      ) {
        return false;
      }
      const patient = await manager.getRepository(Patient).findOne({
        where: { id: patientId, isActive: true },
      });
      return patient !== null;
    });
  }

  async assertMarketingSendAllowed(patientId: string): Promise<void> {
    if (!(await this.isMarketingSendAllowed(patientId))) {
      // One message for every denial reason: the sender learns to stop, not whether a patient
      // exists or why consent is missing.
      throw new ForbiddenException(
        'Marketing consent is not granted for this patient',
      );
    }
  }
}
