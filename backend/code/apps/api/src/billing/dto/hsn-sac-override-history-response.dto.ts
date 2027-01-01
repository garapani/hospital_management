import { ApiProperty } from '@nestjs/swagger';
import { HsnSacOverrideEntryResponseDto } from './hsn-sac-override-entry-response.dto.js';
import { HsnSacOverrideVersionResponseDto } from './hsn-sac-override-version-response.dto.js';
import { HsnSacAuditRecordResponseDto } from './hsn-sac-audit-record-response.dto.js';

export class HsnSacOverrideHistoryResponseDto {
  @ApiProperty({ type: () => HsnSacOverrideEntryResponseDto })
  entry!: HsnSacOverrideEntryResponseDto;

  @ApiProperty({ type: () => [HsnSacOverrideVersionResponseDto], description: 'Every override version ordered by effectiveFrom ascending.' })
  versions!: HsnSacOverrideVersionResponseDto[];

  @ApiProperty({ type: () => [HsnSacAuditRecordResponseDto], description: 'Tenant audit trail for this override and its versions, newest first.' })
  auditTrail!: HsnSacAuditRecordResponseDto[];
}
