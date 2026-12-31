import { IsDateString, IsOptional, IsString, IsUUID } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class CreateAdministrationDto {
  @ApiProperty({ type: String })
  @IsUUID()
  admissionId!: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsUUID()
  prescriptionId?: string;

  @ApiProperty({ type: String })
  @IsString()
  drugName!: string;

  @ApiProperty({ type: String })
  @IsString()
  dose!: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  route?: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsDateString()
  scheduledAt?: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  notes?: string;
}
