import { IsIn, IsOptional, IsString, IsUUID } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import type { SterilizationMethod } from '../entities/cssd.entity.js';

export class StartCycleDto {
  @ApiProperty({ type: String })
  @IsUUID()
  instrumentId!: string;

  @ApiProperty({ enum: ['Steam', 'ETO', 'Chemical'] })
  @IsIn(['Steam', 'ETO', 'Chemical'])
  method!: SterilizationMethod;

  /** Deprecated — ignored when a tenant context with an accountId is active (see §25). */
  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  operatedBy?: string;
}
