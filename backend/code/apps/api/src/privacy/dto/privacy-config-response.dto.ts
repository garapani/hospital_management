import { ApiProperty } from '@nestjs/swagger';
import {
  BREACH_CONTACT_ROLES,
  type BreachContactRole,
} from '../entities/breach-contact.entity.js';
import { RETENTION_CATEGORIES } from '../entities/retention-policy.entity.js';

export class RetentionPolicyResponseDto {
  @ApiProperty({
    type: String,
    nullable: true,
    description: 'Null when the category has no configured policy row',
  })
  id!: string | null;

  @ApiProperty({ enum: [...RETENTION_CATEGORIES] })
  category!: string;

  @ApiProperty({
    type: Boolean,
    description:
      'False when no admin has configured this category (disabled default)',
  })
  configured!: boolean;

  @ApiProperty({ type: Boolean })
  enabled!: boolean;

  @ApiProperty({ type: Number, nullable: true })
  retentionDays!: number | null;

  @ApiProperty({ type: String, nullable: true })
  notes!: string | null;

  @ApiProperty({ type: String, nullable: true })
  updatedBy!: string | null;

  @ApiProperty({ type: String, nullable: true })
  updatedAt!: string | null;
}

export class RetentionPolicyListResponseDto {
  @ApiProperty({ type: () => [RetentionPolicyResponseDto] })
  categories!: RetentionPolicyResponseDto[];
}

export class RetentionCandidateTableDto {
  @ApiProperty({ type: String })
  table!: string;

  @ApiProperty({ type: Number })
  candidateCount!: number;
}

export class FlaggedRetentionCandidateDto {
  @ApiProperty({ type: String })
  table!: string;

  @ApiProperty({ type: String })
  id!: string;
}

export class RetentionPolicyEvaluationItemDto {
  @ApiProperty({ enum: [...RETENTION_CATEGORIES] })
  category!: string;

  @ApiProperty({ type: Boolean })
  configured!: boolean;

  @ApiProperty({ type: Boolean })
  enabled!: boolean;

  @ApiProperty({ type: Number, nullable: true })
  retentionDays!: number | null;

  @ApiProperty({
    type: String,
    nullable: true,
    description:
      'Records with createdAt before this timestamp are flagged as candidates',
  })
  cutoff!: string | null;

  @ApiProperty({
    type: Boolean,
    description:
      'True only when an enabled policy with a duration was evaluated',
  })
  evaluated!: boolean;

  @ApiProperty({ type: Number })
  candidateCount!: number;

  @ApiProperty({ type: () => [RetentionCandidateTableDto] })
  tables!: RetentionCandidateTableDto[];

  @ApiProperty({
    type: () => [FlaggedRetentionCandidateDto],
    description:
      'Bounded sample of candidate records surfaced for manual review; dry-run only — nothing is modified or deleted',
  })
  flaggedCandidates!: FlaggedRetentionCandidateDto[];

  @ApiProperty({
    type: Boolean,
    description: 'True when candidateCount exceeds the bounded flagged sample',
  })
  candidatesTruncated!: boolean;

  @ApiProperty({
    type: String,
    nullable: true,
    description: 'Audit record that captures this evaluation/flagging event',
  })
  auditRecordId!: string | null;
}

export class RetentionEvaluationResponseDto {
  @ApiProperty({
    type: Boolean,
    description: 'Always true; evaluation never deletes',
  })
  dryRun!: boolean;

  @ApiProperty({
    type: Number,
    description: 'Always 0; automatic deletion is not enabled',
  })
  deletionsPerformed!: number;

  @ApiProperty({ type: String })
  evaluatedAt!: string;

  @ApiProperty({ type: () => [RetentionPolicyEvaluationItemDto] })
  policies!: RetentionPolicyEvaluationItemDto[];
}

export class BreachContactResponseDto {
  @ApiProperty({
    type: String,
    nullable: true,
    description: 'Null when no named contact is configured for this role',
  })
  id!: string | null;

  @ApiProperty({ enum: [...BREACH_CONTACT_ROLES] })
  role!: BreachContactRole;

  @ApiProperty({
    type: Boolean,
    description: 'False when no named contact is configured for this role',
  })
  configured!: boolean;

  @ApiProperty({ type: String, nullable: true })
  name!: string | null;

  @ApiProperty({ type: String, nullable: true })
  email!: string | null;

  @ApiProperty({ type: String, nullable: true })
  phone!: string | null;

  @ApiProperty({ type: String, nullable: true })
  updatedBy!: string | null;

  @ApiProperty({ type: String, nullable: true })
  updatedAt!: string | null;
}

export class BreachContactListResponseDto {
  @ApiProperty({ type: () => [BreachContactResponseDto] })
  contacts!: BreachContactResponseDto[];
}
