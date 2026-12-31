import { IsNumber, IsOptional, IsString } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class CreateDepositDto {
  @ApiProperty({ type: String })
  @IsString()
  patientId!: string;

  @ApiProperty({ type: Number })
  @IsNumber()
  amount!: number;

  /** Deprecated — ignored when a tenant context with an accountId is active. */
  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  receivedBy?: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  notes?: string;
}
