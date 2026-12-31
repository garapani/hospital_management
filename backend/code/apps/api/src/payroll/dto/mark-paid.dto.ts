import { IsOptional, IsString } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class MarkPaidDto {
  /** Deprecated — ignored when a tenant context with an accountId is active (see §25). */
  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  processedBy?: string;
}
