import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { API_GLOBAL_PREFIX } from '@hospital/tenant-context';
import request from 'supertest';
import { AppModule } from './app.module.js';

describe('Health probes (integration)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix(API_GLOBAL_PREFIX);
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('serves liveness without authentication or a tenant header', async () => {
    const response = await request(app.getHttpServer()).get('/api/health');

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ status: 'ok' });
    expect(typeof response.body.uptimeSeconds).toBe('number');
  });

  it('serves readiness when the public-schema database responds', async () => {
    const response = await request(app.getHttpServer()).get(
      '/api/health/ready',
    );

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ status: 'ok', database: 'up' });
  });
});
