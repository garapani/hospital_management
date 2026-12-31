import { IsOptional, IsString } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class CancelSurgeryDto {
  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  reason?: string;
}
