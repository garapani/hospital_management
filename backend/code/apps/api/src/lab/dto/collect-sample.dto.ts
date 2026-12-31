import { IsOptional, IsString } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class CollectSampleDto {
  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  sampleCollectedBy?: string;
}
