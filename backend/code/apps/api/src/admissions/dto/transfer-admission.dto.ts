import { IsOptional, IsString } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class TransferAdmissionDto {
  @ApiProperty({ type: String })
  @IsString()
  toBedId!: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  transferredBy?: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  reason?: string;
}
