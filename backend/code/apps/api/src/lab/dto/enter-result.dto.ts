import { IsBoolean, IsOptional, IsString, IsUUID } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class EnterResultDto {
  // uuid column — the §107 write-path-uuid rule.
  @ApiProperty({ type: String })
  @IsUUID()
  componentId!: string;

  @ApiProperty({ type: String })
  @IsString()
  value!: string;

  @ApiProperty({ type: Boolean, required: false })
  @IsOptional()
  @IsBoolean()
  isAbnormal?: boolean;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  enteredBy?: string;
}
