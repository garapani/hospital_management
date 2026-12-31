import { IsNumber, IsOptional, IsString } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class CreateReturnDto {
  @ApiProperty({ type: Number })
  @IsNumber()
  amount!: number;

  @ApiProperty({ type: String })
  @IsString()
  reason!: string;

  /** Deprecated — ignored when a tenant context with an accountId is active. */
  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  returnedBy?: string;
}
