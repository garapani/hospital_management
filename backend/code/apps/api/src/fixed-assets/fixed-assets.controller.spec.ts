import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { PermissionGuard } from '@hospital/auth-guards';
import { TenantContextService } from '@hospital/tenant-context';
import { createApiValidationPipe } from '../app/api-validation-pipe.js';
import { AccountingService } from '../accounting/accounting.service.js';
import { TenantConnectionService } from '../database/tenant-connection.service.js';
import { FixedAssetNumberGeneratorService } from './fixed-asset-number-generator.service.js';
import { FixedAssetsController } from './fixed-assets.controller.js';
import { FixedAssetsService } from './fixed-assets.service.js';
import { FixedAsset } from './entities/fixed-asset.entity.js';

describe('FixedAssetsController dispose & transfer (unit)', () => {
  let app: INestApplication;
  let store: Map<string, FixedAsset>;

  const DEPT_A = '11111111-1111-4111-8111-111111111111';
  const DEPT_B = '22222222-2222-4222-8222-222222222222';
  const ASSET_ID = '33333333-3333-4333-8333-333333333333';

  const repoMock = {
    findOne: jest.fn(({ where: { id } }: { where: { id: string } }) =>
      Promise.resolve(store.get(id) ?? null),
    ),
    save: jest.fn((asset: FixedAsset) => {
      store.set(asset.id, asset);
      return Promise.resolve(asset);
    }),
  };

  const tenantConnectionMock = {
    runInTenantSchema: jest.fn((fn: (manager: unknown) => unknown) =>
      fn({ getRepository: () => repoMock }),
    ),
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [FixedAssetsController],
      providers: [
        FixedAssetsService,
        { provide: TenantConnectionService, useValue: tenantConnectionMock },
        { provide: FixedAssetNumberGeneratorService, useValue: {} },
        { provide: TenantContextService, useValue: { getAccountId: () => 'actor-1' } },
        { provide: AccountingService, useValue: {} },
      ],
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
    store = new Map([
      [
        ASSET_ID,
        {
          id: ASSET_ID,
          assetCode: 'FA-001',
          categoryId: 'cat-1',
          name: 'Ultrasound Machine',
          description: 'Initial install',
          purchaseDate: '2024-01-01',
          purchaseCost: 500000,
          supplierName: null,
          departmentId: DEPT_A,
          condition: 'In Service',
          depreciationMethod: 'straight-line',
          usefulLifeYears: 5,
          salvageValue: 50000,
          isActive: true,
        } as FixedAsset,
      ],
    ]);
    jest.clearAllMocks();
  });

  describe('POST /fixed-assets/:id/dispose', () => {
    it('retires an active asset and records disposal details in description', async () => {
      const res = await request(app.getHttpServer())
        .post(`/fixed-assets/${ASSET_ID}/dispose`)
        .send({ reason: 'End of life', disposalDate: '2026-08-31', disposalValue: 15000 });

      expect(res.status).toBe(201);
      expect(res.body.condition).toBe('Retired');
      expect(res.body.isActive).toBe(false);
      expect(res.body.description).toContain('Initial install');
      expect(res.body.description).toContain('[Disposed 2026-08-31] End of life (disposalValue: 15000)');
    });

    it('rejects disposing an already-retired asset with 409', async () => {
      const asset = store.get(ASSET_ID)!;
      asset.condition = 'Retired';
      asset.isActive = false;

      const res = await request(app.getHttpServer())
        .post(`/fixed-assets/${ASSET_ID}/dispose`)
        .send({ reason: 'Duplicate disposal' });

      expect(res.status).toBe(409);
    });

    it('returns 400 on invalid DTO payloads', async () => {
      const missingReason = await request(app.getHttpServer())
        .post(`/fixed-assets/${ASSET_ID}/dispose`)
        .send({});
      expect(missingReason.status).toBe(400);

      const badDate = await request(app.getHttpServer())
        .post(`/fixed-assets/${ASSET_ID}/dispose`)
        .send({ reason: 'Damaged', disposalDate: 'not-a-date' });
      expect(badDate.status).toBe(400);

      const negativeValue = await request(app.getHttpServer())
        .post(`/fixed-assets/${ASSET_ID}/dispose`)
        .send({ reason: 'Scrap', disposalValue: -5 });
      expect(negativeValue.status).toBe(400);
    });

    it('returns 404 when asset does not exist', async () => {
      const res = await request(app.getHttpServer())
        .post('/fixed-assets/44444444-4444-4444-8444-444444444444/dispose')
        .send({ reason: 'Missing' });

      expect(res.status).toBe(404);
    });
  });

  describe('POST /fixed-assets/:id/transfer', () => {
    it('updates departmentId and appends transfer note', async () => {
      const res = await request(app.getHttpServer())
        .post(`/fixed-assets/${ASSET_ID}/transfer`)
        .send({ departmentId: DEPT_B, notes: 'Moved to Radiology wing' });

      expect(res.status).toBe(201);
      expect(res.body.departmentId).toBe(DEPT_B);
      expect(res.body.description).toContain('Initial install');
      expect(res.body.description).toContain(`${DEPT_A} -> ${DEPT_B}`);
      expect(res.body.description).toContain('Moved to Radiology wing');
    });

    it('rejects transferring a retired asset with 409', async () => {
      const asset = store.get(ASSET_ID)!;
      asset.condition = 'Retired';
      asset.isActive = false;

      const res = await request(app.getHttpServer())
        .post(`/fixed-assets/${ASSET_ID}/transfer`)
        .send({ departmentId: DEPT_B });

      expect(res.status).toBe(409);
    });

    it('rejects transferring to the same department with 409', async () => {
      const res = await request(app.getHttpServer())
        .post(`/fixed-assets/${ASSET_ID}/transfer`)
        .send({ departmentId: DEPT_A });

      expect(res.status).toBe(409);
    });

    it('returns 400 when departmentId is missing or not a UUID', async () => {
      const missing = await request(app.getHttpServer())
        .post(`/fixed-assets/${ASSET_ID}/transfer`)
        .send({});
      expect(missing.status).toBe(400);

      const invalid = await request(app.getHttpServer())
        .post(`/fixed-assets/${ASSET_ID}/transfer`)
        .send({ departmentId: 'not-a-uuid' });
      expect(invalid.status).toBe(400);
    });

    it('returns 404 when asset does not exist', async () => {
      const res = await request(app.getHttpServer())
        .post('/fixed-assets/44444444-4444-4444-8444-444444444444/transfer')
        .send({ departmentId: DEPT_B });

      expect(res.status).toBe(404);
    });
  });
});
