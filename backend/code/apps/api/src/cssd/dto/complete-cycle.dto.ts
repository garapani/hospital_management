import { IsNumber, IsOptional, IsString } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class CompleteCycleDto {
  @ApiProperty({ type: Number })
  @IsNumber()
  sterileHours!: number;

  /** Deprecated — ignored when a tenant context with an accountId is active (see §25). */
  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  operatedBy?: string;
}
