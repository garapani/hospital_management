import {
  Controller,
  Delete,
  Get,
  Post,
  Put,
  Body,
  Param,
  Query,
  HttpCode,
  HttpStatus,
  UseGuards,
} from '@nestjs/common';
import { RequirePermission, PermissionGuard } from '@hospital/auth-guards';
import { AppointmentsService } from './appointments.service.js';
import { CreateAppointmentDto } from './dto/create-appointment.dto.js';
import { UpdateAppointmentDto } from './dto/update-appointment.dto.js';
import { SearchAppointmentsDto } from './dto/search-appointments.dto.js';
import { CancelAppointmentDto } from './dto/cancel-appointment.dto.js';
import { ScheduleQueryDto } from './dto/schedule-query.dto.js';
import { UpsertDoctorScheduleDto } from './dto/upsert-doctor-schedule.dto.js';
import { CreateDoctorLeaveDto } from './dto/create-doctor-leave.dto.js';
import { ApiCreatedResponse, ApiOkResponse } from '@nestjs/swagger';
import {
  AppointmentsAppointmentResponseDto,
  AppointmentsAppointmentListResponseDto,
  AppointmentsDoctorScheduleResponseDto,
  AppointmentsDepartmentScheduleResponseDto,
  AppointmentsDoctorWorkingHoursResponseDto,
  AppointmentsDeleteDoctorScheduleResponseDto,
  AppointmentsDoctorLeaveResponseDto,
  AppointmentsDeleteDoctorLeaveResponseDto,
} from './dto/appointments-response.dto.js';

@Controller('appointments')
@UseGuards(PermissionGuard)
export class AppointmentsController {
  constructor(private readonly appointmentsService: AppointmentsService) {}

  @Post()
  @RequirePermission('appointment.manage')
  @ApiCreatedResponse({ type: AppointmentsAppointmentResponseDto })
  async createAppointment(@Body() body: CreateAppointmentDto) {
    return this.appointmentsService.create(body);
  }

  @Get()
  @RequirePermission('appointment.read')
  @ApiOkResponse({ type: AppointmentsAppointmentListResponseDto })
  async listAppointments(@Query() query: SearchAppointmentsDto) {
    return this.appointmentsService.list(query);
  }

  @Get(':id')
  @RequirePermission('appointment.read')
  @ApiOkResponse({ type: AppointmentsAppointmentResponseDto })
  async getAppointment(@Param('id') id: string) {
    return this.appointmentsService.getById(id);
  }

  @Put(':id')
  @RequirePermission('appointment.manage')
  @ApiOkResponse({ type: AppointmentsAppointmentResponseDto })
  async updateAppointment(
    @Param('id') id: string,
    @Body() body: UpdateAppointmentDto,
  ) {
    return this.appointmentsService.update(id, body);
  }

  @Post(':id/check-in')
  @HttpCode(HttpStatus.OK)
  @RequirePermission('appointment.manage')
  @ApiOkResponse({ type: AppointmentsAppointmentResponseDto })
  async checkInAppointment(@Param('id') id: string) {
    return this.appointmentsService.checkIn(id);
  }

  @Post(':id/complete')
  @HttpCode(HttpStatus.OK)
  @RequirePermission('appointment.manage')
  @ApiOkResponse({ type: AppointmentsAppointmentResponseDto })
  async completeAppointment(@Param('id') id: string) {
    return this.appointmentsService.complete(id);
  }

  @Post(':id/no-show')
  @HttpCode(HttpStatus.OK)
  @RequirePermission('appointment.manage')
  @ApiOkResponse({ type: AppointmentsAppointmentResponseDto })
  async markAppointmentNoShow(@Param('id') id: string) {
    return this.appointmentsService.markNoShow(id);
  }

  @Post(':id/cancel')
  @HttpCode(HttpStatus.OK)
  @RequirePermission('appointment.manage')
  @ApiOkResponse({ type: AppointmentsAppointmentResponseDto })
  async cancelAppointment(
    @Param('id') id: string,
    @Body() body: CancelAppointmentDto,
  ) {
    return this.appointmentsService.cancel(id, body.cancelledRemarks);
  }

  @Get('doctors/:doctorId/working-hours')
  @RequirePermission('appointment.read')
  @ApiOkResponse({
    type: AppointmentsDoctorWorkingHoursResponseDto,
    isArray: true,
  })
  async listDoctorSchedules(@Param('doctorId') doctorId: string) {
    return this.appointmentsService.listDoctorSchedules(doctorId);
  }

  @Post('doctors/:doctorId/working-hours')
  @RequirePermission('appointment.manage')
  @ApiCreatedResponse({ type: AppointmentsDoctorWorkingHoursResponseDto })
  async upsertDoctorSchedule(
    @Param('doctorId') doctorId: string,
    @Body() body: UpsertDoctorScheduleDto,
  ) {
    return this.appointmentsService.upsertDoctorSchedule(doctorId, body);
  }

  @Delete('doctors/:doctorId/working-hours/:scheduleId')
  @RequirePermission('appointment.manage')
  @ApiOkResponse({ type: AppointmentsDeleteDoctorScheduleResponseDto })
  async deleteDoctorSchedule(
    @Param('doctorId') doctorId: string,
    @Param('scheduleId') scheduleId: string,
  ) {
    await this.appointmentsService.deleteDoctorSchedule(doctorId, scheduleId);
    return { success: true };
  }

  @Get('doctors/:doctorId/leaves')
  @RequirePermission('appointment.read')
  @ApiOkResponse({ type: AppointmentsDoctorLeaveResponseDto, isArray: true })
  async listDoctorLeaves(@Param('doctorId') doctorId: string) {
    return this.appointmentsService.listDoctorLeaves(doctorId);
  }

  @Post('doctors/:doctorId/leaves')
  @RequirePermission('appointment.manage')
  @ApiCreatedResponse({ type: AppointmentsDoctorLeaveResponseDto })
  async createDoctorLeave(
    @Param('doctorId') doctorId: string,
    @Body() body: CreateDoctorLeaveDto,
  ) {
    return this.appointmentsService.createDoctorLeave(doctorId, body);
  }

  @Delete('doctors/:doctorId/leaves/:leaveId')
  @RequirePermission('appointment.manage')
  @ApiOkResponse({ type: AppointmentsDeleteDoctorLeaveResponseDto })
  async deleteDoctorLeave(
    @Param('doctorId') doctorId: string,
    @Param('leaveId') leaveId: string,
  ) {
    await this.appointmentsService.deleteDoctorLeave(doctorId, leaveId);
    return { success: true };
  }

  @Get('doctors/:doctorId/schedule')
  @RequirePermission('appointment.read')
  @ApiOkResponse({ type: AppointmentsDoctorScheduleResponseDto })
  async getDoctorSchedule(
    @Param('doctorId') doctorId: string,
    @Query() query: ScheduleQueryDto,
  ) {
    return this.appointmentsService.getDoctorSchedule(doctorId, query.date);
  }

  @Get('departments/:departmentId/schedule')
  @RequirePermission('appointment.read')
  @ApiOkResponse({ type: AppointmentsDepartmentScheduleResponseDto })
  async getDepartmentSchedule(
    @Param('departmentId') departmentId: string,
    @Query() query: ScheduleQueryDto,
  ) {
    return this.appointmentsService.getDepartmentSchedule(
      departmentId,
      query.date,
    );
  }
}
