import { PaginationQueryDto } from '@hospital/pagination';
import { Type } from 'class-transformer';
import { IsIn, IsNumber, IsOptional, IsUUID } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import type { PayslipStatus } from '../entities/payslip.entity.js';

export class ListPayslipsQueryDto extends PaginationQueryDto {
  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsUUID()
  employeeId?: string;

  @ApiProperty({ type: Number, required: false })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  month?: number;

  @ApiProperty({ type: Number, required: false })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  year?: number;

  @ApiProperty({ enum: ['Draft', 'Paid'], required: false })
  @IsOptional()
  @IsIn(['Draft', 'Paid'])
  status?: PayslipStatus;
}
