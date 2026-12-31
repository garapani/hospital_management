import { IsOptional, IsString } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class VerifyRadiologyRequisitionDto {
  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  verifiedBy?: string;
}
