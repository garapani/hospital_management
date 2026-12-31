import { IsOptional, IsString } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class VerifyRequisitionDto {
  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  verifiedBy?: string;
}
