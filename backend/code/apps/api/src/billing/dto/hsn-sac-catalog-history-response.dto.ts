import { ApiProperty } from '@nestjs/swagger';
import { HsnSacCatalogEntryResponseDto } from './hsn-sac-catalog-entry-response.dto.js';
import { HsnSacRateVersionResponseDto } from './hsn-sac-rate-version-response.dto.js';
import { HsnSacRateAuditResponseDto } from './hsn-sac-rate-audit-response.dto.js';

export class HsnSacCatalogHistoryResponseDto {
  @ApiProperty({ type: () => HsnSacCatalogEntryResponseDto })
  entry!: HsnSacCatalogEntryResponseDto;

  @ApiProperty({ type: () => [HsnSacRateVersionResponseDto], description: 'Every version ordered by effectiveFrom ascending.' })
  versions!: HsnSacRateVersionResponseDto[];

  @ApiProperty({ type: () => [HsnSacRateAuditResponseDto], description: 'Append-only audit trail, newest first.' })
  auditTrail!: HsnSacRateAuditResponseDto[];
}
