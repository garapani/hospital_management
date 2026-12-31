import { BadRequestException, ConflictException } from '@nestjs/common';
import { EntityManager } from 'typeorm';
import { TenantConnectionService } from '../database/tenant-connection.service.js';
import { Appointment } from './entities/appointment.entity.js';
import { DoctorSchedule } from './entities/doctor-schedule.entity.js';
import { DoctorLeave } from './entities/doctor-leave.entity.js';
import {
  AppointmentsService,
  generateSlotsFromSchedules,
  getDayOfWeekUtc,
  isTimeCoveredByLeave,
} from './appointments.service.js';

function createMockService(data: {
  appointments?: Partial<Appointment>[];
  schedules?: Partial<DoctorSchedule>[];
  leaves?: Partial<DoctorLeave>[];
}) {
  const saved: unknown[] = [];
  const makeRepo = (entity: unknown) => {
    if (entity === Appointment) {
      return {
        find: jest.fn().mockResolvedValue(data.appointments ?? []),
        findOne: jest.fn().mockResolvedValue(null),
        create: jest.fn((x: unknown) => x),
        save: jest.fn(async (x: unknown) => {
          saved.push(x);
          return x;
        }),
      };
    }
    if (entity === DoctorSchedule) {
      return {
        find: jest.fn().mockResolvedValue(data.schedules ?? []),
        findOne: jest.fn().mockResolvedValue(null),
        create: jest.fn((x: unknown) => x),
        save: jest.fn(async (x: unknown) => x),
        remove: jest.fn(async (x: unknown) => x),
      };
    }
    if (entity === DoctorLeave) {
      return {
        find: jest.fn().mockResolvedValue(data.leaves ?? []),
        findOne: jest.fn().mockResolvedValue(null),
        create: jest.fn((x: unknown) => x),
        save: jest.fn(async (x: unknown) => x),
        remove: jest.fn(async (x: unknown) => x),
      };
    }
    return { findOne: jest.fn().mockResolvedValue(null) };
  };

  const manager = { getRepository: jest.fn(makeRepo) } as unknown as EntityManager;
  const tenantConnection = {
    runInTenantSchema: jest.fn(async (work: (m: EntityManager) => Promise<unknown>) => work(manager)),
  } as unknown as TenantConnectionService;

  return { service: new AppointmentsService(tenantConnection), saved };
}

describe('Doctor availability helpers', () => {
  it('generates sorted unique slots from active shifts only', () => {
    const slots = generateSlotsFromSchedules([
      { startTime: '09:00', endTime: '10:30', slotDurationMinutes: 30, isActive: true } as DoctorSchedule,
      { startTime: '14:00', endTime: '15:00', slotDurationMinutes: 60, isActive: true } as DoctorSchedule,
      { startTime: '16:00', endTime: '17:00', slotDurationMinutes: 30, isActive: false } as DoctorSchedule,
    ]);
    expect(slots).toEqual(['09:00', '09:30', '10:00', '14:00']);
  });

  it('detects full-day and partial-day leaves accurately', () => {
    expect(isTimeCoveredByLeave('10:00', [{ startTime: null, endTime: null } as DoctorLeave])).toBe(true);
    expect(isTimeCoveredByLeave('10:00', [{ startTime: '09:00', endTime: '11:00' } as DoctorLeave])).toBe(true);
    expect(isTimeCoveredByLeave('11:00', [{ startTime: '09:00', endTime: '11:00' } as DoctorLeave])).toBe(false);
  });

  it('computes UTC day of week without local TZ drift', () => {
    // 2026-12-28 is a Monday (1)
    expect(getDayOfWeekUtc('2026-12-28')).toBe(1);
  });
});

describe('AppointmentsService doctor working hours & leaves', () => {
  it('keeps default 16 slots when no DoctorSchedule rows exist', async () => {
    const { service } = createMockService({
      appointments: [{ appointmentTime: '09:00' }],
    });

    const result = await service.getDoctorSchedule('doc-1', '2026-12-28');
    expect(result.totalSlots).toBe(16);
    expect(result.bookedSlots).toEqual(['09:00']);
    expect(result.available).toBe(true);
    expect(result.onLeave).toBe(false);
    expect(result.availableSlots).toHaveLength(15);
  });

  it('uses configured shifts and excludes partial leaves and booked slots', async () => {
    const { service } = createMockService({
      schedules: [
        { dayOfWeek: 1, startTime: '09:00', endTime: '11:00', slotDurationMinutes: 30, isActive: true },
      ],
      leaves: [{ leaveDate: '2026-12-28', startTime: '09:30', endTime: '10:00' }],
      appointments: [{ appointmentTime: '10:00' }],
    });

    const result = await service.getDoctorSchedule('doc-1', '2026-12-28');
    expect(result.totalSlots).toBe(3); // 09:00, 10:00, 10:30 (09:30 excluded by leave)
    expect(result.bookedSlots).toEqual(['10:00']);
    expect(result.availableSlots).toEqual(['09:00', '10:30']);
    expect(result.available).toBe(true);
  });

  it('marks full-day leave unavailable with zero slots', async () => {
    const { service } = createMockService({
      leaves: [{ leaveDate: '2026-12-28', startTime: null, endTime: null }],
    });

    const result = await service.getDoctorSchedule('doc-1', '2026-12-28');
    expect(result.onLeave).toBe(true);
    expect(result.available).toBe(false);
    expect(result.totalSlots).toBe(0);
    expect(result.availableSlots).toEqual([]);
  });

  it('rejects booking during leave or outside configured working hours', async () => {
    const leaveMock = createMockService({
      leaves: [{ leaveDate: '2026-12-28', startTime: '10:00', endTime: '12:00' }],
    });
    await expect(
      leaveMock.service.create({
        doctorId: 'doc-1',
        firstName: 'A',
        lastName: 'B',
        contactNumber: '999',
        appointmentDate: '2026-12-28',
        appointmentTime: '10:30',
        appointmentType: 'OPD',
      }),
    ).rejects.toThrow(ConflictException);

    const hoursMock = createMockService({
      schedules: [
        { dayOfWeek: 1, startTime: '09:00', endTime: '12:00', slotDurationMinutes: 30, isActive: true },
      ],
    });
    await expect(
      hoursMock.service.create({
        doctorId: 'doc-1',
        firstName: 'A',
        lastName: 'B',
        contactNumber: '999',
        appointmentDate: '2026-12-28',
        appointmentTime: '15:00',
        appointmentType: 'OPD',
      }),
    ).rejects.toThrow(ConflictException);
  });

  it('validates working-hours and leave time ranges', async () => {
    const { service } = createMockService({});

    await expect(
      service.upsertDoctorSchedule('doc-1', { dayOfWeek: 1, startTime: '12:00', endTime: '09:00' }),
    ).rejects.toThrow(BadRequestException);

    await expect(
      service.createDoctorLeave('doc-1', { leaveDate: '2026-12-28', startTime: '09:00' }),
    ).rejects.toThrow(BadRequestException);

    await expect(
      service.createDoctorLeave('doc-1', { leaveDate: '2026-12-28', startTime: '12:00', endTime: '10:00' }),
    ).rejects.toThrow(BadRequestException);
  });
});
