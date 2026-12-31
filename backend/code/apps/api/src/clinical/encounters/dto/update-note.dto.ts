import { IsIn, IsOptional, IsString } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class UpdateNoteDto {
  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  chiefComplaint?: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  historyOfPresentingIllness?: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  physicalExamination?: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  plan?: string;

  // Only 'Signed' is a real transition a caller can request (a note starts 'Draft' and the
  // service itself rejects any further edit once 'Signed' — see EncountersService.updateNote).
  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsIn(['Draft', 'Signed'])
  status?: string;
}
