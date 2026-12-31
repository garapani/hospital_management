import { IsUUID } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class LinkPatientDto {
  // uuid column — the §107 write-path-uuid rule.
  @ApiProperty({ type: String })
  @IsUUID()
  patientId!: string;
}
