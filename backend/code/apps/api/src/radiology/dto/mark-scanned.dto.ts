import { IsOptional, IsString } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class MarkScannedDto {
  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  scannedBy?: string;
}
