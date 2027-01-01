import { IsNumber, IsOptional, IsString, Matches, Max, Min } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class UpdatePlatformHsnSacRateVersionDto {
  @ApiProperty({ type: Number, required: false, minimum: 0, maximum: 100 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  ratePercent?: number;

  @ApiProperty({ type: String, required: false, example: '2027-04-01' })
  @IsOptional()
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'effectiveFrom must be a date in YYYY-MM-DD format' })
  effectiveFrom?: string;
}
