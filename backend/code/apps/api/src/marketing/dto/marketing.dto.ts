import {
  IsDateString,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
} from 'class-validator';
import { PaginationQueryDto } from '@hospital/pagination';
import { ApiProperty } from '@nestjs/swagger';

import type { ReferralSourceType } from '../entities/marketing.entity.js';

const REFERRAL_SOURCE_TYPES = [
  'Doctor',
  'Walk-in',
  'Advertising',
  'Social Media',
  'Other',
] as const;

export class CreateSourceDto {
  @ApiProperty({ type: String })
  @IsString()
  name!: string;

  @ApiProperty({
    enum: ['Doctor', 'Walk-in', 'Advertising', 'Social Media', 'Other'],
    required: false,
  })
  @IsOptional()
  @IsIn(REFERRAL_SOURCE_TYPES)
  sourceType?: ReferralSourceType;
}

export class RecordReferralDto {
  // UUID-typed columns — the read DTOs already use @IsUUID; the write path must match or a bad
  // id turns an FK violation into a raw 500 (code-review-findings-2026-08-25 marketing P3).
  @ApiProperty({ type: String })
  @IsUUID()
  patientId!: string;

  @ApiProperty({ type: String })
  @IsUUID()
  sourceId!: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsUUID()
  referredByDoctorId?: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsDateString()
  referredAt?: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  notes?: string;
}

// Extends PaginationQueryDto (not hand-rolled @IsNumber() page/limit) — see ot.dto.ts's
// ListSurgeriesQueryDto for why: a non-integer limit would otherwise reach paginate()'s
// .skip()/.take() as a float, which Postgres rejects with a 500 instead of a clean 400.
export class ListReferralsQueryDto extends PaginationQueryDto {
  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsUUID()
  patientId?: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsUUID()
  sourceId?: string;
}
