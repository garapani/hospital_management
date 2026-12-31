import { IsOptional, IsString } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class EnterReportDto {
  @ApiProperty({ type: String })
  @IsString()
  reportText!: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  indication?: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  performerId?: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  reportEnteredBy?: string;
}
