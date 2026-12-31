import { IsOptional, IsString } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class CancelRadiologyRequisitionDto {
  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  cancelReason?: string;
}
