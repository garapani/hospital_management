import { IsUUID } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class CreateRadiologyRequisitionDto {
  // uuid columns — the §107 write-path-uuid rule.
  @ApiProperty({ type: String })
  @IsUUID()
  orderItemId!: string;

  @ApiProperty({ type: String })
  @IsUUID()
  imagingItemId!: string;
}
