import { IsString } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class ReRunChargeCaptureDto {
  /** The completed order item whose charge was skipped or failed and should be re-attempted. */
  @ApiProperty({ type: String })
  @IsString()
  orderItemId!: string;
}
