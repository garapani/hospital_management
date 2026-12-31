import { IsBoolean, IsOptional, IsString, IsUUID } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class CreateDepartmentDto {
  @ApiProperty({ type: String })
  @IsString()
  departmentCode!: string;

  @ApiProperty({ type: String })
  @IsString()
  departmentName!: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ type: Boolean, required: false })
  @IsOptional()
  @IsBoolean()
  isAppointmentApplicable?: boolean;

  // uuid column — a plain string here would turn a bad parent id into a raw 500 on the FK
  // (code-review-findings-2026-08-25 platform cross-cutting P3).
  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsUUID()
  parentDepartmentId?: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  roomNumber?: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  noticeText?: string;
}
