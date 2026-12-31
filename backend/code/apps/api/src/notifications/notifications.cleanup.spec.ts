import { validate } from 'class-validator';
import { plainToInstance } from 'class-transformer';
import { EntityManager } from 'typeorm';
import { REQUIRED_PERMISSION_KEY, RequestContextFactory } from '@hospital/auth-guards';
import { TenantConnectionService } from '../database/tenant-connection.service.js';
import { NotificationsService } from './notifications.service.js';
import { NotificationsController } from './notifications.controller.js';
import { CleanupNotificationsDto } from './dto/cleanup-notifications.dto.js';

function createServiceWithMockQb(affected?: number) {
  const execute = jest.fn().mockResolvedValue({ affected });
  const andWhere = jest.fn().mockReturnThis();
  const where = jest.fn().mockReturnThis();
  const from = jest.fn().mockReturnThis();
  const del = jest.fn().mockReturnThis();
  const qb = { delete: del, from, where, andWhere, execute };
  const manager = {
    getRepository: jest.fn().mockReturnValue({
      createQueryBuilder: jest.fn().mockReturnValue(qb),
    }),
  } as unknown as EntityManager;
  const runInTenantSchema = jest.fn(async (work: (m: EntityManager) => Promise<unknown>) => work(manager));
  const tenantConnection = { runInTenantSchema } as unknown as TenantConnectionService;
  return {
    service: new NotificationsService(tenantConnection),
    qb,
    runInTenantSchema,
  };
}

describe('NotificationsService.cleanupOldNotifications', () => {
  it('defaults to 90 days retention and excludes unread notifications', async () => {
    const { service, qb, runInTenantSchema } = createServiceWithMockQb(5);

    const before = Date.now();
    const result = await service.cleanupOldNotifications();
    const after = Date.now();

    expect(runInTenantSchema).toHaveBeenCalledTimes(1);
    expect(qb.delete).toHaveBeenCalledTimes(1);
    expect(qb.where).toHaveBeenCalledWith('"createdAt" < :cutoffDate', {
      cutoffDate: expect.any(Date),
    });
    expect(qb.andWhere).toHaveBeenCalledWith('"isRead" = true');
    expect(result.deletedCount).toBe(5);
    expect(result.retentionDays).toBe(90);
    expect(result.includeUnread).toBe(false);

    const cutoffMs = new Date(result.cutoff).getTime();
    const expected90d = 90 * 24 * 60 * 60 * 1000;
    expect(cutoffMs).toBeGreaterThanOrEqual(before - expected90d - 1000);
    expect(cutoffMs).toBeLessThanOrEqual(after - expected90d + 1000);
  });

  it('includes unread notifications when includeUnread is true and defaults deletedCount to 0', async () => {
    const { service, qb } = createServiceWithMockQb(undefined);

    const result = await service.cleanupOldNotifications(30, true);

    expect(qb.andWhere).not.toHaveBeenCalled();
    expect(result.deletedCount).toBe(0);
    expect(result.retentionDays).toBe(30);
    expect(result.includeUnread).toBe(true);
  });
});

describe('CleanupNotificationsDto', () => {
  it('accepts an empty object and valid values', async () => {
    expect(await validate(plainToInstance(CleanupNotificationsDto, {}))).toHaveLength(0);
    expect(
      await validate(plainToInstance(CleanupNotificationsDto, { retentionDays: 30, includeUnread: true })),
    ).toHaveLength(0);
  });

  it('rejects invalid retentionDays and includeUnread', async () => {
    expect(await validate(plainToInstance(CleanupNotificationsDto, { retentionDays: 0 }))).not.toHaveLength(0);
    expect(await validate(plainToInstance(CleanupNotificationsDto, { retentionDays: -10 }))).not.toHaveLength(0);
    expect(await validate(plainToInstance(CleanupNotificationsDto, { retentionDays: 1.5 }))).not.toHaveLength(0);
    expect(await validate(plainToInstance(CleanupNotificationsDto, { includeUnread: 'yes' }))).not.toHaveLength(0);
  });
});

describe('NotificationsController.cleanup', () => {
  it('overrides class-level permission with identity.accounts.manage and delegates to service', async () => {
    const permission = Reflect.getMetadata(
      REQUIRED_PERMISSION_KEY,
      NotificationsController.prototype.cleanup,
    );
    expect(permission).toBe('identity.accounts.manage');

    const cleanupOldNotifications = jest.fn().mockResolvedValue({
      deletedCount: 2,
      retentionDays: 60,
      cutoff: '2026-01-01T00:00:00.000Z',
      includeUnread: false,
    });
    const controller = new NotificationsController(
      { cleanupOldNotifications } as unknown as NotificationsService,
      {} as RequestContextFactory,
    );

    const result = await controller.cleanup({ retentionDays: 60, includeUnread: false });
    expect(cleanupOldNotifications).toHaveBeenCalledWith(60, false);
    expect(result.deletedCount).toBe(2);
  });
});
