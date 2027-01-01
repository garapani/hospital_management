import {
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import {
  MAX_RETENTION_DAYS,
  MAX_RETENTION_NOTES_LENGTH,
} from '../entities/retention-policy.entity.js';

/**
 * Full replacement of one category's retention policy (PUT semantics). Durations are always an
 * admin setting: there is no default and enabling a category requires a positive `retentionDays`.
 */
export class UpsertRetentionPolicyDto {
  @ApiProperty({
    type: Boolean,
    description:
      'Turn retention evaluation/flagging on for this category. Unconfigured categories are disabled by default.',
  })
  @IsBoolean()
  enabled!: boolean;

  @ApiProperty({
    type: Number,
    required: false,
    nullable: true,
    minimum: 1,
    maximum: MAX_RETENTION_DAYS,
    description:
      'Tenant-chosen retention window in days (1-36500). Required when enabled is true; no statutory duration is applied by the platform.',
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(MAX_RETENTION_DAYS)
  retentionDays?: number | null;

  @ApiProperty({
    type: String,
    required: false,
    nullable: true,
    maxLength: MAX_RETENTION_NOTES_LENGTH,
    description:
      'Optional free-text note recording the tenant/legal basis for the chosen retention window.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(MAX_RETENTION_NOTES_LENGTH)
  notes?: string | null;
}
