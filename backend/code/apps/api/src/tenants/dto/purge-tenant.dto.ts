import { IsString } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class PurgeTenantDto {
  /** Must exactly match the :hospitalId path param — typed confirmation for an irreversible op. */
  @ApiProperty({ type: String })
  @IsString()
  confirmHospitalId!: string;
}
