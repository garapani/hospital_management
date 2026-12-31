import { Injectable } from '@nestjs/common';
import { EntityManager } from 'typeorm';
import { TenantConnectionService } from '../database/tenant-connection.service.js';
import { SequenceNumberGeneratorService } from '../database/sequence-number-generator.service.js';

@Injectable()
export class PharmacyDispensingNumberGeneratorService {
  private readonly sequenceGenerator: SequenceNumberGeneratorService;

  constructor(tenantConnection: TenantConnectionService) {
    this.sequenceGenerator = new SequenceNumberGeneratorService(tenantConnection);
  }

  generateNextDispensingNumber(prefix = 'RX', manager?: EntityManager): Promise<string> {
    return this.sequenceGenerator.generateNext('pharmacy_dispensing_sequences', prefix, manager);
  }
}
