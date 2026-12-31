import { Injectable, NotFoundException, BadRequestException, ConflictException } from '@nestjs/common';
import { EntityManager, In, Not, QueryFailedError } from 'typeorm';
import { TenantConnectionService } from '../database/tenant-connection.service.js';
import { Appointment } from './entities/appointment.entity.js';
import { DoctorSchedule } from './entities/doctor-schedule.entity.js';
import { DoctorLeave } from './entities/doctor-leave.entity.js';
import { Department } from '../master-data/entities/department.entity.js';
import { Patient } from '../patients/entities/patient.entity.js';
import { paginate, PaginatedResponseDto } from '@hospital/pagination';
import { SearchAppointmentsDto } from './dto/search-appointments.dto.js';
import { UpsertDoctorScheduleDto } from './dto/upsert-doctor-schedule.dto.js';
import { CreateDoctorLeaveDto } from './dto/create-doctor-leave.dto.js';

export function parseTimeToMinutes(timeStr: string): number {
  const [hours, minutes] = timeStr.slice(0, 5).split(':').map(Number);
  return hours * 60 + minutes;
}

export function formatMinutesToTime(totalMinutes: number): string {
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

export function getDayOfWeekUtc(dateStr: string): number {
  return new Date(`${dateStr}T00:00:00Z`).getUTCDay();
}

export function isTimeCoveredByLeave(timeStr: string, leaves: DoctorLeave[]): boolean {
  const targetMinutes = parseTimeToMinutes(timeStr);
  return leaves.some((leave) => {
    if (!leave.startTime || !leave.endTime) {
      return true; // full-day leave
    }
    const startMin = parseTimeToMinutes(leave.startTime);
    const endMin = parseTimeToMinutes(leave.endTime);
    return targetMinutes >= startMin && targetMinutes < endMin;
  });
}

export function generateSlotsFromSchedules(schedules: DoctorSchedule[]): string[] {
  const slotSet = new Set<string>();
  for (const schedule of schedules) {
    if (!schedule.isActive) continue;
    const startMin = parseTimeToMinutes(schedule.startTime);
    const endMin = parseTimeToMinutes(schedule.endTime);
    const duration = Math.max(5, schedule.slotDurationMinutes || 30);
    for (let t = startMin; t + duration <= endMin; t += duration) {
      slotSet.add(formatMinutesToTime(t));
    }
  }
  return Array.from(slotSet).sort();
}

export interface CreateAppointmentInput {
  patientId?: string;
  firstName: string;
  lastName: string;
  contactNumber: string;
  appointmentDate: string;
  appointmentTime: string;
  doctorId?: string;
  departmentId?: string;
  appointmentType: string;
  reason?: string;
}

export interface UpdateAppointmentInput {
  patientId?: string;
  firstName?: string;
  lastName?: string;
  contactNumber?: string;
  appointmentDate?: string;
  appointmentTime?: string;
  doctorId?: string;
  departmentId?: string;
  appointmentType?: string;
  reason?: string;
}

// Statuses that still occupy a doctor/department slot — excludes Cancelled and NoShow, which
// free it up. Used everywhere a query needs "does this appointment still hold its slot", not
// just the literal 'Scheduled' status, so checking a patient in doesn't silently let a second
// appointment get double-booked into the same slot.
const ACTIVE_APPOINTMENT_STATUSES = ['Scheduled', 'CheckedIn', 'Completed'] as const;

export interface AppointmentFilters {
  date?: string;
  doctorId?: string;
  departmentId?: string;
  status?: string;
}

@Injectable()
export class AppointmentsService {
  constructor(private readonly tenantConnection: TenantConnectionService) {}

  async create(input: CreateAppointmentInput): Promise<Appointment> {
    return this.tenantConnection.runInTenantSchema(async (manager) => {
      if (input.patientId) {
        const patient = await manager.getRepository(Patient).findOne({ where: { id: input.patientId } });
        if (!patient) {
          throw new NotFoundException(`Patient ${input.patientId} not found`);
        }
      }

      // Check department schedule capacity if departmentId is provided
      if (input.departmentId && input.appointmentDate) {
        const department = await manager.getRepository(Department).findOne({ 
          where: { id: input.departmentId } 
        });
        
        if (department?.maxDailyAppointments) {
          // Count existing appointments for this department on the requested date
          const existingCount = await manager.getRepository(Appointment).count({
            where: {
              departmentId: input.departmentId,
              appointmentDate: input.appointmentDate,
              status: In(ACTIVE_APPOINTMENT_STATUSES),
            },
          });

          if (existingCount >= department.maxDailyAppointments) {
            throw new ConflictException(
              `Department ${department.departmentName} has reached its maximum daily capacity of ${department.maxDailyAppointments} appointments for ${input.appointmentDate}`
            );
          }
        }
      }
      
      // Check for doctor availability (leaves & configured working hours) and conflicts
      if (input.doctorId && input.appointmentDate && input.appointmentTime) {
        await this.assertDoctorAvailable(manager, input.doctorId, input.appointmentDate, input.appointmentTime);
        const conflictingAppointment = await manager.getRepository(Appointment).findOne({
          where: {
            doctorId: input.doctorId,
            appointmentDate: input.appointmentDate,
            appointmentTime: input.appointmentTime,
            status: In(ACTIVE_APPOINTMENT_STATUSES),
          },
        });

        if (conflictingAppointment) {
          throw new ConflictException(
            `Doctor already has an appointment scheduled at ${input.appointmentTime} on ${input.appointmentDate}`
          );
        }
      }
      
      const repo = manager.getRepository(Appointment);
      const appointment = repo.create({
        ...input,
        status: 'Scheduled',
      });
      try {
        return await repo.save(appointment);
      } catch (error) {
        if (
          error instanceof QueryFailedError &&
          (error as QueryFailedError & { constraint?: string }).constraint ===
            'UQ_appointments_active_doctor_slot'
        ) {
          throw new ConflictException(
            `Doctor already has an appointment scheduled at ${input.appointmentTime} on ${input.appointmentDate}`,
          );
        }
        throw error;
      }
    });
  }

  async getById(id: string): Promise<Appointment> {
    return this.tenantConnection.runInTenantSchema(async (manager) => {
      const appointment = await manager.getRepository(Appointment).findOne({ where: { id } });
      if (!appointment) {
        throw new NotFoundException(`Appointment ${id} not found`);
      }
      return appointment;
    });
  }

  async update(id: string, input: UpdateAppointmentInput): Promise<Appointment> {
    return this.tenantConnection.runInTenantSchema(async (manager) => {
      const repo = manager.getRepository(Appointment);
      const appointment = await repo.findOne({ where: { id } });
      if (!appointment) {
        throw new NotFoundException(`Appointment ${id} not found`);
      }
      if (appointment.status === 'Cancelled') {
        throw new ConflictException(`Appointment ${id} is cancelled and cannot be updated`);
      }
      if (input.patientId) {
        const patient = await manager.getRepository(Patient).findOne({ where: { id: input.patientId } });
        if (!patient) {
          throw new NotFoundException(`Patient ${input.patientId} not found`);
        }
      }

      const isReschedule =
        input.appointmentDate !== undefined ||
        input.appointmentTime !== undefined ||
        input.doctorId !== undefined ||
        input.departmentId !== undefined;

      if (isReschedule) {
        const nextDate = input.appointmentDate ?? appointment.appointmentDate;
        const nextTime = input.appointmentTime ?? appointment.appointmentTime;
        const nextDoctorId = input.doctorId ?? appointment.doctorId;
        const nextDepartmentId = input.departmentId ?? appointment.departmentId;

        if (nextDepartmentId && nextDate) {
          const department = await manager.getRepository(Department).findOne({
            where: { id: nextDepartmentId },
          });

          if (department?.maxDailyAppointments) {
            const existingCount = await manager.getRepository(Appointment).count({
              where: {
                departmentId: nextDepartmentId,
                appointmentDate: nextDate,
                status: In(ACTIVE_APPOINTMENT_STATUSES),
                id: Not(id),
              },
            });

            if (existingCount >= department.maxDailyAppointments) {
              throw new ConflictException(
                `Department ${department.departmentName} has reached its maximum daily capacity of ${department.maxDailyAppointments} appointments for ${nextDate}`,
              );
            }
          }
        }

        if (nextDoctorId && nextDate && nextTime) {
          await this.assertDoctorAvailable(manager, nextDoctorId, nextDate, nextTime);
          const conflictingAppointment = await manager.getRepository(Appointment).findOne({
            where: {
              doctorId: nextDoctorId,
              appointmentDate: nextDate,
              appointmentTime: nextTime,
              status: In(ACTIVE_APPOINTMENT_STATUSES),
              id: Not(id),
            },
          });

          if (conflictingAppointment) {
            throw new ConflictException(
              `Doctor already has an appointment scheduled at ${nextTime} on ${nextDate}`,
            );
          }
        }
      }

      Object.assign(appointment, input);
      try {
        return await repo.save(appointment);
      } catch (error) {
        if (
          error instanceof QueryFailedError &&
          (error as QueryFailedError & { constraint?: string }).constraint ===
            'UQ_appointments_active_doctor_slot'
        ) {
          throw new ConflictException(
            `Doctor already has an appointment scheduled at ${appointment.appointmentTime} on ${appointment.appointmentDate}`,
          );
        }
        throw error;
      }
    });
  }

  async checkIn(id: string): Promise<Appointment> {
    return this.tenantConnection.runInTenantSchema(async (manager) => {
      const repo = manager.getRepository(Appointment);
      const appointment = await repo.findOne({ where: { id } });
      if (!appointment) {
        throw new NotFoundException(`Appointment ${id} not found`);
      }
      if (appointment.status !== 'Scheduled') {
        throw new ConflictException(`Appointment ${id} is ${appointment.status} and cannot be checked in`);
      }
      appointment.status = 'CheckedIn';
      return repo.save(appointment);
    });
  }

  async complete(id: string): Promise<Appointment> {
    return this.tenantConnection.runInTenantSchema(async (manager) => {
      const repo = manager.getRepository(Appointment);
      const appointment = await repo.findOne({ where: { id } });
      if (!appointment) {
        throw new NotFoundException(`Appointment ${id} not found`);
      }
      if (appointment.status !== 'Scheduled' && appointment.status !== 'CheckedIn') {
        throw new ConflictException(`Appointment ${id} is ${appointment.status} and cannot be completed`);
      }
      appointment.status = 'Completed';
      return repo.save(appointment);
    });
  }

  async markNoShow(id: string): Promise<Appointment> {
    return this.tenantConnection.runInTenantSchema(async (manager) => {
      const repo = manager.getRepository(Appointment);
      const appointment = await repo.findOne({ where: { id } });
      if (!appointment) {
        throw new NotFoundException(`Appointment ${id} not found`);
      }
      if (appointment.status !== 'Scheduled' && appointment.status !== 'CheckedIn') {
        throw new ConflictException(`Appointment ${id} is ${appointment.status} and cannot be marked as a no-show`);
      }
      appointment.status = 'NoShow';
      return repo.save(appointment);
    });
  }

  async cancel(id: string, cancelledRemarks: string): Promise<Appointment> {
    if (!cancelledRemarks || cancelledRemarks.trim() === '') {
      throw new BadRequestException('cancelledRemarks is required');
    }
    
    return this.tenantConnection.runInTenantSchema(async (manager) => {
      const repo = manager.getRepository(Appointment);
      const appointment = await repo.findOne({ where: { id } });
      if (!appointment) {
        throw new NotFoundException(`Appointment ${id} not found`);
      }
      if (appointment.status === 'Cancelled') {
        throw new ConflictException(`Appointment ${id} is already cancelled`);
      }
      appointment.status = 'Cancelled';
      appointment.cancelledRemarks = cancelledRemarks;
      return repo.save(appointment);
    });
  }

  async list(query: SearchAppointmentsDto): Promise<PaginatedResponseDto<Appointment>> {
    return this.tenantConnection.runInTenantSchema(async (manager) => {
      const qb = manager.getRepository(Appointment).createQueryBuilder('appointment');
      
      if (query.date) {
        qb.andWhere('appointment.appointmentDate = :date', { date: query.date });
      }
      if (query.doctorId) {
        qb.andWhere('appointment.doctorId = :doctorId', { doctorId: query.doctorId });
      }
      if (query.departmentId) {
        qb.andWhere('appointment.departmentId = :departmentId', { departmentId: query.departmentId });
      }
      if (query.patientId) {
        qb.andWhere('appointment.patientId = :patientId', { patientId: query.patientId });
      }
      if (query.status) {
        qb.andWhere('appointment.status = :status', { status: query.status });
      }
      
      qb.orderBy('appointment.appointmentDate', 'ASC');
      qb.addOrderBy('appointment.appointmentTime', 'ASC');
      
      return paginate(qb, query);
    });
  }
  
  private async assertDoctorAvailable(
    manager: EntityManager,
    doctorId: string,
    appointmentDate: string,
    appointmentTime: string,
  ): Promise<void> {
    const leaves = await manager.getRepository(DoctorLeave).find({
      where: { doctorId, leaveDate: appointmentDate },
    });
    if (isTimeCoveredByLeave(appointmentTime, leaves)) {
      throw new ConflictException(
        `Doctor is on leave at ${appointmentTime} on ${appointmentDate}`,
      );
    }

    const allSchedules = await manager.getRepository(DoctorSchedule).find({
      where: { doctorId },
    });
    if (allSchedules.length === 0) {
      return; // Backward compatible: no configured shifts means default open schedule
    }

    const dayOfWeek = getDayOfWeekUtc(appointmentDate);
    const activeDayShifts = allSchedules.filter((s) => s.isActive && s.dayOfWeek === dayOfWeek);
    const targetMinutes = parseTimeToMinutes(appointmentTime);
    const withinShift = activeDayShifts.some(
      (s) =>
        targetMinutes >= parseTimeToMinutes(s.startTime) &&
        targetMinutes < parseTimeToMinutes(s.endTime),
    );
    if (!withinShift) {
      throw new ConflictException(
        `Doctor is not available at ${appointmentTime} on ${appointmentDate} (outside configured working hours)`,
      );
    }
  }

  // --- Doctor Working Hours ---
  async listDoctorSchedules(doctorId: string): Promise<DoctorSchedule[]> {
    return this.tenantConnection.runInTenantSchema(async (manager) =>
      manager.getRepository(DoctorSchedule).find({
        where: { doctorId },
        order: { dayOfWeek: 'ASC', startTime: 'ASC' },
      }),
    );
  }

  async upsertDoctorSchedule(doctorId: string, dto: UpsertDoctorScheduleDto): Promise<DoctorSchedule> {
    if (parseTimeToMinutes(dto.startTime) >= parseTimeToMinutes(dto.endTime)) {
      throw new BadRequestException('startTime must be before endTime');
    }

    return this.tenantConnection.runInTenantSchema(async (manager) => {
      const repo = manager.getRepository(DoctorSchedule);
      const existing = await repo.findOne({
        where: { doctorId, dayOfWeek: dto.dayOfWeek, startTime: dto.startTime },
      });
      if (existing) {
        existing.endTime = dto.endTime;
        if (dto.slotDurationMinutes !== undefined) existing.slotDurationMinutes = dto.slotDurationMinutes;
        if (dto.isActive !== undefined) existing.isActive = dto.isActive;
        return repo.save(existing);
      }
      return repo.save(
        repo.create({
          doctorId,
          dayOfWeek: dto.dayOfWeek,
          startTime: dto.startTime,
          endTime: dto.endTime,
          slotDurationMinutes: dto.slotDurationMinutes ?? 30,
          isActive: dto.isActive ?? true,
        }),
      );
    });
  }

  async deleteDoctorSchedule(doctorId: string, scheduleId: string): Promise<void> {
    return this.tenantConnection.runInTenantSchema(async (manager) => {
      const repo = manager.getRepository(DoctorSchedule);
      const existing = await repo.findOne({ where: { id: scheduleId, doctorId } });
      if (!existing) {
        throw new NotFoundException(`Doctor schedule ${scheduleId} not found`);
      }
      await repo.remove(existing);
    });
  }

  // --- Doctor Leaves ---
  async listDoctorLeaves(doctorId: string): Promise<DoctorLeave[]> {
    return this.tenantConnection.runInTenantSchema(async (manager) =>
      manager.getRepository(DoctorLeave).find({
        where: { doctorId },
        order: { leaveDate: 'ASC', startTime: 'ASC' },
      }),
    );
  }

  async createDoctorLeave(doctorId: string, dto: CreateDoctorLeaveDto): Promise<DoctorLeave> {
    if ((dto.startTime && !dto.endTime) || (!dto.startTime && dto.endTime)) {
      throw new BadRequestException('Both startTime and endTime must be provided for partial-day leave');
    }
    if (dto.startTime && dto.endTime && parseTimeToMinutes(dto.startTime) >= parseTimeToMinutes(dto.endTime)) {
      throw new BadRequestException('startTime must be before endTime');
    }

    return this.tenantConnection.runInTenantSchema(async (manager) => {
      const repo = manager.getRepository(DoctorLeave);
      return repo.save(
        repo.create({
          doctorId,
          leaveDate: dto.leaveDate,
          startTime: dto.startTime ?? null,
          endTime: dto.endTime ?? null,
          reason: dto.reason ?? null,
        }),
      );
    });
  }

  async deleteDoctorLeave(doctorId: string, leaveId: string): Promise<void> {
    return this.tenantConnection.runInTenantSchema(async (manager) => {
      const repo = manager.getRepository(DoctorLeave);
      const existing = await repo.findOne({ where: { id: leaveId, doctorId } });
      if (!existing) {
        throw new NotFoundException(`Doctor leave ${leaveId} not found`);
      }
      await repo.remove(existing);
    });
  }

  /**
   * Check if a doctor has available slots on a given date
   */
  async getDoctorSchedule(
    doctorId: string,
    date: string,
  ): Promise<{ available: boolean; bookedSlots: string[]; totalSlots: number; availableSlots: string[]; onLeave: boolean }> {
    return this.tenantConnection.runInTenantSchema(async (manager) => {
      const [appointments, allSchedules, leaves] = await Promise.all([
        manager.getRepository(Appointment).find({
          where: {
            doctorId,
            appointmentDate: date,
            status: In(ACTIVE_APPOINTMENT_STATUSES),
          },
          order: { appointmentTime: 'ASC' },
        }),
        manager.getRepository(DoctorSchedule).find({ where: { doctorId } }),
        manager.getRepository(DoctorLeave).find({ where: { doctorId, leaveDate: date } }),
      ]);

      const bookedSlots = appointments.map((a) => a.appointmentTime);
      const bookedSet = new Set(bookedSlots.map((t) => t.slice(0, 5)));
      const hasFullDayLeave = leaves.some((l) => !l.startTime || !l.endTime);

      if (allSchedules.length === 0) {
        // Backward compatibility: assuming 8-hour workday (09:00-17:00) with 30-min slots = 16 slots
        const defaultSlots = generateSlotsFromSchedules([
          {
            startTime: '09:00',
            endTime: '17:00',
            slotDurationMinutes: 30,
            isActive: true,
          } as DoctorSchedule,
        ]);
        const openSlots = defaultSlots.filter((s) => !isTimeCoveredByLeave(s, leaves));
        const availableSlots = openSlots.filter((s) => !bookedSet.has(s));
        return {
          available: !hasFullDayLeave && availableSlots.length > 0,
          bookedSlots,
          totalSlots: openSlots.length,
          availableSlots,
          onLeave: hasFullDayLeave,
        };
      }

      const dayOfWeek = getDayOfWeekUtc(date);
      const dayShifts = allSchedules.filter((s) => s.isActive && s.dayOfWeek === dayOfWeek);
      const generatedSlots = generateSlotsFromSchedules(dayShifts);
      const openSlots = generatedSlots.filter((s) => !isTimeCoveredByLeave(s, leaves));
      const availableSlots = openSlots.filter((s) => !bookedSet.has(s));

      return {
        available: !hasFullDayLeave && availableSlots.length > 0,
        bookedSlots,
        totalSlots: openSlots.length,
        availableSlots,
        onLeave: hasFullDayLeave,
      };
    });
  }
  
  /**
   * Get department's daily appointment capacity and current bookings
   */
  async getDepartmentSchedule(departmentId: string, date: string): Promise<{ maxCapacity: number | null; currentBookings: number; available: boolean }> {
    return this.tenantConnection.runInTenantSchema(async (manager) => {
      const department = await manager.getRepository(Department).findOne({ 
        where: { id: departmentId } 
      });
      
      if (!department) {
        throw new NotFoundException(`Department ${departmentId} not found`);
      }
      
      const currentBookings = await manager.getRepository(Appointment).count({
        where: {
          departmentId,
          appointmentDate: date,
          status: In(ACTIVE_APPOINTMENT_STATUSES),
        },
      });

      return {
        maxCapacity: department.maxDailyAppointments,
        currentBookings,
        available: !department.maxDailyAppointments || currentBookings < department.maxDailyAppointments,
      };
    });
  }
}
