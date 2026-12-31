import { IsDateString, IsOptional, IsString, IsUUID } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class CreateTaskDto {
  @ApiProperty({ type: String })
  @IsUUID()
  admissionId!: string;

  @ApiProperty({ type: String })
  @IsString()
  taskType!: string;

  @ApiProperty({ type: String })
  @IsString()
  description!: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsDateString()
  dueAt?: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  assignedTo?: string;
}
