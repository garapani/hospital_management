import { ApiProperty } from '@nestjs/swagger';

export class AppointmentsAppointmentResponseDto {
  @ApiProperty({ type: String })
  id!: string;

  @ApiProperty({ type: String, nullable: true })
  patientId!: string;

  @ApiProperty({ type: String })
  firstName!: string;

  @ApiProperty({ type: String })
  lastName!: string;

  @ApiProperty({ type: String })
  contactNumber!: string;

  @ApiProperty({ type: String })
  appointmentDate!: string;

  @ApiProperty({ type: String })
  appointmentTime!: string;

  @ApiProperty({ type: String, nullable: true })
  doctorId!: string;

  @ApiProperty({ type: String, nullable: true })
  departmentId!: string;

  @ApiProperty({ type: String })
  appointmentType!: string;

  @ApiProperty({ type: String })
  status!: string;

  @ApiProperty({ type: String, nullable: true })
  reason!: string;

  @ApiProperty({ type: String, nullable: true })
  cancelledRemarks!: string;

  @ApiProperty({ type: String })
  createdAt!: string;

  @ApiProperty({ type: String })
  updatedAt!: string;
}

export class AppointmentsAppointmentListResponseDtoDataItemDto {
  @ApiProperty({ type: String })
  id!: string;

  @ApiProperty({ type: String, nullable: true })
  patientId!: string;

  @ApiProperty({ type: String })
  firstName!: string;

  @ApiProperty({ type: String })
  lastName!: string;

  @ApiProperty({ type: String })
  contactNumber!: string;

  @ApiProperty({ type: String })
  appointmentDate!: string;

  @ApiProperty({ type: String })
  appointmentTime!: string;

  @ApiProperty({ type: String, nullable: true })
  doctorId!: string;

  @ApiProperty({ type: String, nullable: true })
  departmentId!: string;

  @ApiProperty({ type: String })
  appointmentType!: string;

  @ApiProperty({ type: String })
  status!: string;

  @ApiProperty({ type: String, nullable: true })
  reason!: string;

  @ApiProperty({ type: String, nullable: true })
  cancelledRemarks!: string;

  @ApiProperty({ type: String })
  createdAt!: string;

  @ApiProperty({ type: String })
  updatedAt!: string;
}

export class AppointmentsAppointmentListResponseDtoMetaDto {
  @ApiProperty({ type: Number })
  total!: number;

  @ApiProperty({ type: Number })
  page!: number;

  @ApiProperty({ type: Number })
  limit!: number;

  @ApiProperty({ type: Number })
  totalPages!: number;
}

export class AppointmentsAppointmentListResponseDto {
  @ApiProperty({
    type: () => [AppointmentsAppointmentListResponseDtoDataItemDto],
  })
  data!: AppointmentsAppointmentListResponseDtoDataItemDto[];

  @ApiProperty({ type: () => AppointmentsAppointmentListResponseDtoMetaDto })
  meta!: AppointmentsAppointmentListResponseDtoMetaDto;
}

export class AppointmentsDoctorScheduleResponseDto {
  @ApiProperty({ type: Boolean })
  available!: boolean;

  @ApiProperty({ type: [String] })
  bookedSlots!: string[];

  @ApiProperty({ type: Number })
  totalSlots!: number;

  @ApiProperty({ type: [String], required: false })
  availableSlots?: string[];

  @ApiProperty({ type: Boolean, required: false })
  onLeave?: boolean;
}

export class AppointmentsDepartmentScheduleResponseDto {
  @ApiProperty({ type: Number, nullable: true })
  maxCapacity!: number;

  @ApiProperty({ type: Number })
  currentBookings!: number;

  @ApiProperty({ type: Boolean })
  available!: boolean;
}

export class AppointmentsDoctorWorkingHoursResponseDto {
  @ApiProperty({ type: String })
  id!: string;

  @ApiProperty({ type: String })
  doctorId!: string;

  @ApiProperty({ type: Number })
  dayOfWeek!: number;

  @ApiProperty({ type: String })
  startTime!: string;

  @ApiProperty({ type: String })
  endTime!: string;

  @ApiProperty({ type: Number })
  slotDurationMinutes!: number;

  @ApiProperty({ type: Boolean })
  isActive!: boolean;

  @ApiProperty({ type: String })
  createdAt!: string;

  @ApiProperty({ type: String })
  updatedAt!: string;
}

export class AppointmentsDeleteDoctorScheduleResponseDto {
  @ApiProperty({ type: Boolean })
  success!: boolean;
}

export class AppointmentsDoctorLeaveResponseDto {
  @ApiProperty({ type: String })
  id!: string;

  @ApiProperty({ type: String })
  doctorId!: string;

  @ApiProperty({ type: String })
  leaveDate!: string;

  @ApiProperty({ type: String, nullable: true })
  startTime!: string;

  @ApiProperty({ type: String, nullable: true })
  endTime!: string;

  @ApiProperty({ type: String, nullable: true })
  reason!: string;

  @ApiProperty({ type: String })
  createdAt!: string;

  @ApiProperty({ type: String })
  updatedAt!: string;
}

export class AppointmentsDeleteDoctorLeaveResponseDto {
  @ApiProperty({ type: Boolean })
  success!: boolean;
}
