import { IsOptional, IsString, IsUUID } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class CreateEntryDto {
  @ApiProperty({ type: String })
  @IsUUID()
  invoiceId!: string;

  @ApiProperty({ type: String })
  @IsUUID()
  doctorId!: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  ruleId?: string;

  /** Deprecated — ignored when a tenant context with an accountId is active (see §25). */
  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  recordedBy?: string;
}
