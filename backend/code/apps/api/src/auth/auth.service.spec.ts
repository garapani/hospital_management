import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import bcrypt from 'bcryptjs';
import request from 'supertest';
import { TenantContextService } from '@hospital/tenant-context';
import { createApiValidationPipe } from '../app/api-validation-pipe.js';
import { AccountsService } from '../accounts/accounts.service.js';
import { PackagesService } from '../packages/packages.service.js';
import { TenantsService } from '../tenants/tenants.service.js';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { RefreshTokenRevocationService } from './refresh-token-revocation.service.js';

describe('AuthService & AuthController logout/revocation (unit)', () => {
  let app: INestApplication;
  let authService: AuthService;
  let jwtService: JwtService;
  let revocationService: RefreshTokenRevocationService;

  const passwordHash = bcrypt.hashSync('secret-pass-123', 4);
  const fakeAccount = {
    id: 'acc-1',
    username: 'dr.test',
    displayName: 'Dr. Test',
    passwordHash,
    isActive: true,
    lockedUntil: null,
    needsPasswordUpdate: false,
    accountType: 'staff' as const,
    patientId: null,
    wardId: null,
  };

  const accountsServiceMock = {
    findByUsernameWithRoles: jest.fn().mockResolvedValue({
      account: fakeAccount,
      roleIds: ['role-1'],
      roleNames: ['Doctor'],
    }),
    getAccountWithRoles: jest.fn().mockResolvedValue({
      account: fakeAccount,
      roleIds: ['role-1'],
      roleNames: ['Doctor'],
    }),
    getPermissionNamesForRoles: jest.fn().mockResolvedValue(['appointment.read']),
    resetFailedLogins: jest.fn().mockResolvedValue(undefined),
    recordFailedLogin: jest.fn().mockResolvedValue(1),
    lockAccount: jest.fn().mockResolvedValue(undefined),
  };

  const tenantContextMock = {
    getTenantId: jest.fn().mockReturnValue('hospital-1'),
    run: jest.fn((_ctx: unknown, fn: () => unknown) => fn()),
  };

  const packagesServiceMock = {
    filterPermissions: jest.fn((_h: string, perms: string[]) => Promise.resolve(perms)),
  };

  const tenantsServiceMock = {
    getTenant: jest.fn().mockResolvedValue({ status: 'active', packageCode: 'basic' }),
  };

  beforeAll(async () => {
    jwtService = new JwtService({ secret: 'unit-test-jwt-secret' });

    const moduleRef = await Test.createTestingModule({
      controllers: [AuthController],
      providers: [
        AuthService,
        RefreshTokenRevocationService,
        { provide: JwtService, useValue: jwtService },
        { provide: AccountsService, useValue: accountsServiceMock },
        { provide: TenantContextService, useValue: tenantContextMock },
        { provide: PackagesService, useValue: packagesServiceMock },
        { provide: TenantsService, useValue: tenantsServiceMock },
      ],
    }).compile();

    authService = moduleRef.get(AuthService);
    revocationService = moduleRef.get(RefreshTokenRevocationService);

    app = moduleRef.createNestApplication();
    app.useGlobalPipes(createApiValidationPipe());
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('login issues a refresh token with a UUID jti claim', async () => {
    const result = await authService.login({ username: 'dr.test', password: 'secret-pass-123' });
    expect('refreshToken' in result).toBe(true);
    if (!('refreshToken' in result)) return;

    const decoded = jwtService.decode(result.refreshToken) as { jti?: string; type?: string };
    expect(decoded.type).toBe('refresh');
    expect(decoded.jti).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i);
  });

  it('POST /auth/logout revokes the refresh token and POST /auth/refresh returns 401', async () => {
    const loginRes = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ username: 'dr.test', password: 'secret-pass-123' });
    expect(loginRes.status).toBe(200);
    const { refreshToken } = loginRes.body as { refreshToken: string };

    const logoutRes = await request(app.getHttpServer())
      .post('/auth/logout')
      .send({ refreshToken });
    expect(logoutRes.status).toBe(200);
    expect(logoutRes.body).toEqual({ success: true });

    const refreshRes = await request(app.getHttpServer())
      .post('/auth/refresh')
      .send({ refreshToken });
    expect(refreshRes.status).toBe(401);
  });

  it('logout is idempotent when called repeatedly with the same token', async () => {
    const loginRes = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ username: 'dr.test', password: 'secret-pass-123' });
    const { refreshToken } = loginRes.body as { refreshToken: string };

    const first = await request(app.getHttpServer()).post('/auth/logout').send({ refreshToken });
    const second = await request(app.getHttpServer()).post('/auth/logout').send({ refreshToken });
    expect(first.status).toBe(200);
    expect(second.status).toBe(200);
    expect(second.body).toEqual({ success: true });

    const refreshRes = await request(app.getHttpServer()).post('/auth/refresh').send({ refreshToken });
    expect(refreshRes.status).toBe(401);
  });

  it('logout handles invalid tokens and access tokens cleanly without throwing or revoking', async () => {
    const revokeSpy = jest.spyOn(revocationService, 'revoke');
    revokeSpy.mockClear();

    const invalidRes = await request(app.getHttpServer())
      .post('/auth/logout')
      .send({ refreshToken: 'not-a-valid-jwt' });
    expect(invalidRes.status).toBe(200);
    expect(invalidRes.body).toEqual({ success: true });

    const loginRes = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ username: 'dr.test', password: 'secret-pass-123' });
    const { accessToken } = loginRes.body as { accessToken: string };

    const accessAsLogout = await request(app.getHttpServer())
      .post('/auth/logout')
      .send({ refreshToken: accessToken });
    expect(accessAsLogout.status).toBe(200);
    expect(revokeSpy).not.toHaveBeenCalled();

    revokeSpy.mockRestore();
  });

  it('refresh rotates the jti and revokes the old refresh token', async () => {
    const loginRes = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ username: 'dr.test', password: 'secret-pass-123' });
    const oldRefresh = loginRes.body.refreshToken as string;
    const oldJti = (jwtService.decode(oldRefresh) as { jti: string }).jti;

    const refreshRes = await request(app.getHttpServer())
      .post('/auth/refresh')
      .send({ refreshToken: oldRefresh });
    expect(refreshRes.status).toBe(200);
    const newRefresh = refreshRes.body.refreshToken as string;
    const newJti = (jwtService.decode(newRefresh) as { jti: string }).jti;
    expect(newJti).toBeDefined();
    expect(newJti).not.toBe(oldJti);

    // Replaying the old refresh token after rotation must be rejected with 401.
    const replayRes = await request(app.getHttpServer())
      .post('/auth/refresh')
      .send({ refreshToken: oldRefresh });
    expect(replayRes.status).toBe(401);
  });
});
