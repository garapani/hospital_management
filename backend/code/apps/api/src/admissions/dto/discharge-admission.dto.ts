import { IsOptional, IsString } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class DischargeAdmissionDto {
  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  dischargedBy?: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  dischargeType?: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  dischargeCondition?: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  dischargeSummary?: string;
}
