import { IsNotEmpty, IsString } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class CancelAppointmentDto {
  @ApiProperty({ type: String })
  @IsString()
  @IsNotEmpty()
  cancelledRemarks!: string;
}
