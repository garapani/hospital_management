import { EntityManager } from 'typeorm';
import { TenantConnectionService } from './tenant-connection.service.js';
import { SequenceNumberGeneratorService } from './sequence-number-generator.service.js';

describe('SequenceNumberGeneratorService', () => {
  it('uses the caller-provided EntityManager directly without opening a new transaction', async () => {
    const runInTenantSchema = jest.fn();
    const tenantConnection = { runInTenantSchema } as unknown as TenantConnectionService;
    const manager = {
      query: jest.fn().mockResolvedValue([{ lastSequence: 7 }]),
    } as unknown as EntityManager;

    const service = new SequenceNumberGeneratorService(tenantConnection);
    const result = await service.generateNext('pharmacy_dispensing_sequences', 'RX', manager);

    const year = new Date().getFullYear();
    expect(result).toBe(`RX-${year}-00007`);
    expect(manager.query).toHaveBeenCalledTimes(1);
    expect(runInTenantSchema).not.toHaveBeenCalled();
  });

  it('falls back to tenantConnection.runInTenantSchema when no manager is provided', async () => {
    const manager = {
      query: jest.fn().mockResolvedValue([{ lastSequence: 12 }]),
    } as unknown as EntityManager;
    const runInTenantSchema = jest.fn(async (work: (m: EntityManager) => Promise<string>) => work(manager));
    const tenantConnection = { runInTenantSchema } as unknown as TenantConnectionService;

    const service = new SequenceNumberGeneratorService(tenantConnection);
    const result = await service.generateNext('pharmacy_dispensing_sequences', 'RX');

    const year = new Date().getFullYear();
    expect(result).toBe(`RX-${year}-00012`);
    expect(runInTenantSchema).toHaveBeenCalledTimes(1);
    expect(manager.query).toHaveBeenCalledTimes(1);
  });

  it('rejects unsafe sequence table names', async () => {
    const tenantConnection = { runInTenantSchema: jest.fn() } as unknown as TenantConnectionService;
    const service = new SequenceNumberGeneratorService(tenantConnection);

    await expect(service.generateNext('bad-name; DROP TABLE x', 'RX')).rejects.toThrow(
      'Refusing to use unsafe sequence table name',
    );
  });
});
