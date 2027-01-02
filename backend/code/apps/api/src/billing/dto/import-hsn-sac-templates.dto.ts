import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsString,
  MaxLength,
} from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class ImportHsnSacTemplatesDto {
  @ApiProperty({
    type: [String],
    example: ['30049099', '999311'],
    description:
      "Platform-global template codes to copy into this tenant's HSN/SAC catalog (code metadata plus every effective-dated rate version). Codes already present in the tenant catalog are skipped and reported, never overwritten.",
  })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(200)
  @IsString({ each: true })
  @MaxLength(20, { each: true })
  codes!: string[];
}
