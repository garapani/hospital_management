import { IsNumber, IsOptional, IsString, IsUUID } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class CreateRuleDto {
  @ApiProperty({ type: String })
  @IsUUID()
  doctorId!: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  departmentId?: string;

  @ApiProperty({ type: Number })
  @IsNumber()
  fractionPercent!: number;
}
