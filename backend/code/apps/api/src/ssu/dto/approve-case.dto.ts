import { IsOptional, IsString } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class ApproveCaseDto {
  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  decisionNotes?: string;

  /** Deprecated — ignored when a tenant context with an accountId is active (see §25). */
  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  approvedBy?: string;
}
