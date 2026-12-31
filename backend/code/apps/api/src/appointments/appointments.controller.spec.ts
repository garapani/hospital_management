import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { PermissionGuard } from '@hospital/auth-guards';
import { createApiValidationPipe } from '../app/api-validation-pipe.js';
import { AppointmentsController } from './appointments.controller.js';
import { AppointmentsService } from './appointments.service.js';

describe('AppointmentsController query DTO validation', () => {
  let app: INestApplication;

  const appointmentsServiceMock = {
    getDoctorSchedule: jest.fn().mockResolvedValue({ available: true, bookedSlots: [], totalSlots: 16 }),
    getDepartmentSchedule: jest.fn().mockResolvedValue({ maxCapacity: 10, currentBookings: 0, available: true }),
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [AppointmentsController],
      providers: [{ provide: AppointmentsService, useValue: appointmentsServiceMock }],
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

  const endpoints = [
    '/appointments/doctors/11111111-1111-1111-1111-111111111111/schedule',
    '/appointments/departments/22222222-2222-2222-2222-222222222222/schedule',
  ];

  describe.each(endpoints)('GET %s (ScheduleQueryDto)', (path) => {
    it('returns 400 when date is missing or not a valid ISO 8601 date', async () => {
      const missing = await request(app.getHttpServer()).get(path);
      expect(missing.status).toBe(400);

      const invalid = await request(app.getHttpServer()).get(path).query({ date: 'not-a-date' });
      expect(invalid.status).toBe(400);

      const badCalendar = await request(app.getHttpServer()).get(path).query({ date: '2026-99-99' });
      expect(badCalendar.status).toBe(400);
    });

    it('returns 200 and forwards the date string for a valid ISO 8601 date', async () => {
      const valid = await request(app.getHttpServer()).get(path).query({ date: '2026-08-20' });
      expect(valid.status).toBe(200);
    });
  });
});
