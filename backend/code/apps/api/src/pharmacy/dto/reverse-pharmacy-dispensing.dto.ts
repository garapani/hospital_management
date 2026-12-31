import { IsOptional, IsString } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class ReversePharmacyDispensingDto {
  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  reversalReason?: string;
}
