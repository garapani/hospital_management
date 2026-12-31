import { IsISO8601, IsNotEmpty, IsNumber, IsOptional, IsString, Min } from 'class-validator';

export class DisposeFixedAssetDto {
  @IsString()
  @IsNotEmpty()
  reason!: string;

  @IsOptional()
  @IsISO8601()
  disposalDate?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  disposalValue?: number;
}
