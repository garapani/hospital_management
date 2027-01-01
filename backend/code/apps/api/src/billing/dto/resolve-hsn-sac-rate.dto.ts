import { IsNotEmpty, IsOptional, IsString, Matches, MaxLength } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class ResolveHsnSacRateQueryDto {
  @ApiProperty({ type: String, example: '30049099' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(20)
  code!: string;

  @ApiProperty({ type: String, required: false, example: '2027-04-01' })
  @IsOptional()
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'effectiveOn must be a date in YYYY-MM-DD format' })
  effectiveOn?: string;
}
