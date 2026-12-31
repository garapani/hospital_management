import {
  IsOptional,
  IsString,
  IsEnum,
  IsInt,
  Min,
  Max,
  IsDateString,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty } from '@nestjs/swagger';
import type { AuditAction } from '../entities/audit-record.entity.js';

export class SearchAuditRecordsDto {
  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsDateString()
  startDate?: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsDateString()
  endDate?: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  tableName?: string;

  @ApiProperty({
    enum: ['create', 'update', 'delete', 'read'],
    required: false,
  })
  @IsOptional()
  @IsEnum(['create', 'update', 'delete', 'read'])
  action?: AuditAction;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  changedByAccountId?: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  recordId?: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  correlationId?: string;

  @ApiProperty({ type: Number, required: false })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page = 1;

  @ApiProperty({ type: Number, required: false })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit = 50;
}
