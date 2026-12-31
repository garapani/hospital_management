import {
  IsDateString,
  IsEmail,
  IsIn,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
} from 'class-validator';
import { PaginationQueryDto } from '@hospital/pagination';
import { ApiProperty } from '@nestjs/swagger';
import type { EmploymentType } from '../entities/employee.entity.js';

export class CreateEmployeeDto {
  @ApiProperty({ type: String })
  @IsString()
  firstName!: string;

  @ApiProperty({ type: String })
  @IsString()
  lastName!: string;

  // UUID-typed column — the read DTO already uses @IsUUID; a string here would 500 on the FK
  // (code-review-findings-2026-08-25 employee P3).
  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsUUID()
  departmentId?: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  designation?: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  phone?: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsEmail()
  email?: string;

  @ApiProperty({ type: String })
  @IsDateString()
  joinDate!: string;

  @ApiProperty({ enum: ['FullTime', 'PartTime', 'Contract'], required: false })
  @IsOptional()
  @IsIn(['FullTime', 'PartTime', 'Contract'])
  employmentType?: EmploymentType;

  @ApiProperty({ type: Number, required: false })
  @IsOptional()
  @IsNumber()
  monthlyBasicSalary?: number;

  /** Deprecated — ignored by the service (§25); kept so existing callers keep working. */
  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  createdBy?: string;
}

export class UpdateEmployeeDto {
  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  firstName?: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  lastName?: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsUUID()
  departmentId?: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  designation?: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  phone?: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsEmail()
  email?: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsDateString()
  joinDate?: string;

  @ApiProperty({ enum: ['FullTime', 'PartTime', 'Contract'], required: false })
  @IsOptional()
  @IsIn(['FullTime', 'PartTime', 'Contract'])
  employmentType?: EmploymentType;

  @ApiProperty({ type: Number, required: false })
  @IsOptional()
  @IsNumber()
  monthlyBasicSalary?: number;
}

// Extends PaginationQueryDto — without it the ValidationPipe strips page/limit and the list is
// permanently pinned to the service's default page size (code-review-findings-2026-08-25
// employee P2).
export class ListEmployeesQueryDto extends PaginationQueryDto {
  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsUUID()
  departmentId?: string;

  @ApiProperty({ enum: ['FullTime', 'PartTime', 'Contract'], required: false })
  @IsOptional()
  @IsIn(['FullTime', 'PartTime', 'Contract'])
  employmentType?: EmploymentType;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  q?: string;
}
