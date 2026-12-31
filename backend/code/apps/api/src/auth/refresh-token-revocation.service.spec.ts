import { RefreshTokenRevocationService } from './refresh-token-revocation.service.js';

describe('RefreshTokenRevocationService', () => {
  it('stores and reports revoked jtis in memory when NODE_ENV=test', async () => {
    const service = new RefreshTokenRevocationService();

    expect(await service.isRevoked('jti-1')).toBe(false);
    await service.revoke('jti-1', 60);
    expect(await service.isRevoked('jti-1')).toBe(true);
    expect(await service.isRevoked('jti-2')).toBe(false);
  });

  it('ignores empty jti or non-positive TTL', async () => {
    const service = new RefreshTokenRevocationService();

    await service.revoke('', 60);
    await service.revoke('jti-zero', 0);
    await service.revoke('jti-neg', -10);

    expect(await service.isRevoked('')).toBe(false);
    expect(await service.isRevoked('jti-zero')).toBe(false);
    expect(await service.isRevoked('jti-neg')).toBe(false);
  });

  it('expires revoked jtis after TTL elapses', async () => {
    jest.useFakeTimers();
    try {
      const service = new RefreshTokenRevocationService();
      await service.revoke('jti-exp', 10);
      expect(await service.isRevoked('jti-exp')).toBe(true);

      jest.advanceTimersByTime(10_001);
      expect(await service.isRevoked('jti-exp')).toBe(false);
    } finally {
      jest.useRealTimers();
    }
  });
});
