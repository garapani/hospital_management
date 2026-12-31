import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { PermissionGuard } from '@hospital/auth-guards';
import { createApiValidationPipe } from '../app/api-validation-pipe.js';
import { AccountsController } from './accounts.controller.js';
import { AccountsService } from './accounts.service.js';

describe('AccountsController query DTO validation', () => {
  let app: INestApplication;

  const accountsServiceMock = {
    listDirectory: jest.fn().mockResolvedValue([]),
    listAccounts: jest.fn().mockResolvedValue({ items: [], total: 0 }),
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [AccountsController],
      providers: [{ provide: AccountsService, useValue: accountsServiceMock }],
    })
      .overrideGuard(PermissionGuard)
      .useValue({ canActivate: () => true })
      .compile();

    app = moduleRef.createNestApplication();
    app.useGlobalPipes(createApiValidationPipe());
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('GET /accounts/directory (DirectoryQueryDto)', () => {
    it('returns 400 when role is missing or empty', async () => {
      const missing = await request(app.getHttpServer()).get('/accounts/directory');
      expect(missing.status).toBe(400);

      const empty = await request(app.getHttpServer()).get('/accounts/directory').query({ role: '' });
      expect(empty.status).toBe(400);
    });

    it('returns 200 and forwards role when present', async () => {
      const valid = await request(app.getHttpServer()).get('/accounts/directory').query({ role: 'Doctor' });
      expect(valid.status).toBe(200);
      expect(accountsServiceMock.listDirectory).toHaveBeenCalledWith('Doctor');
    });
  });

  describe('GET /accounts (ListAccountsQueryDto)', () => {
    it('returns 400 for non-numeric or out-of-range limit/offset', async () => {
      for (const query of [
        { limit: 'abc' },
        { offset: 'xyz' },
        { limit: 0 },
        { limit: 101 },
        { limit: 1.5 },
        { offset: -1 },
      ]) {
        const res = await request(app.getHttpServer()).get('/accounts').query(query);
        expect(res.status).toBe(400);
      }
      expect(accountsServiceMock.listAccounts).not.toHaveBeenCalled();
    });

    it('uses defaults (50, 0) when omitted and forwards valid numeric values', async () => {
      const omitted = await request(app.getHttpServer()).get('/accounts');
      expect(omitted.status).toBe(200);
      expect(accountsServiceMock.listAccounts).toHaveBeenCalledWith(50, 0);

      const valid = await request(app.getHttpServer()).get('/accounts').query({ limit: 10, offset: 20 });
      expect(valid.status).toBe(200);
      expect(accountsServiceMock.listAccounts).toHaveBeenCalledWith(10, 20);
    });
  });
});
