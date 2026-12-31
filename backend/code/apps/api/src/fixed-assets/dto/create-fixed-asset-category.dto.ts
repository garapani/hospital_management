import { IsString } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class CreateFixedAssetCategoryDto {
  @ApiProperty({ type: String })
  @IsString()
  name!: string;
}
