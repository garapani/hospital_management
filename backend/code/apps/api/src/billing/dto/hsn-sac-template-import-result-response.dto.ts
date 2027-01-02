import { ApiProperty } from '@nestjs/swagger';
import { HsnSacOverrideEntryResponseDto } from './hsn-sac-override-entry-response.dto.js';
import { HsnSacTemplateImportSkippedDto } from './hsn-sac-template-import-skipped-response.dto.js';

export class HsnSacTemplateImportResultResponseDto {
  @ApiProperty({
    type: [HsnSacOverrideEntryResponseDto],
    description: 'Tenant catalog entries created by this import (with all copied versions).',
  })
  imported!: HsnSacOverrideEntryResponseDto[];

  @ApiProperty({
    type: [HsnSacTemplateImportSkippedDto],
    description: 'Requested codes that were not imported, each with its reason.',
  })
  skipped!: HsnSacTemplateImportSkippedDto[];
}
