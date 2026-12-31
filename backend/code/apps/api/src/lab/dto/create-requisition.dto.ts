import { IsString, IsUUID } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class CreateRequisitionDto {
  // uuid columns — the §107 write-path-uuid rule.
  @ApiProperty({ type: String })
  @IsUUID()
  orderItemId!: string;

  @ApiProperty({ type: String })
  @IsUUID()
  testId!: string;

  @ApiProperty({ type: String })
  @IsString()
  specimenType!: string;
}
