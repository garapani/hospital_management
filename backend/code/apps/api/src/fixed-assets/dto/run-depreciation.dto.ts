import { IsNumber } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class RunDepreciationDto {
  /** 1-12. */
  @ApiProperty({ type: Number })
  @IsNumber()
  month!: number;

  /** Valid 4-digit year. */
  @ApiProperty({ type: Number })
  @IsNumber()
  year!: number;
}
