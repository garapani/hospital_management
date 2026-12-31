import { IsOptional, IsString } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class CompleteSurgeryDto {
  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  postOpNotes?: string;
}
