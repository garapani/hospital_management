import { IsIn, IsOptional, IsString, IsUUID } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class CreateHandoffNoteDto {
  @ApiProperty({ type: String })
  @IsUUID()
  admissionId!: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsIn(['Day', 'Evening', 'Night'])
  shift?: string;

  @ApiProperty({ type: String })
  @IsString()
  note!: string;
}
