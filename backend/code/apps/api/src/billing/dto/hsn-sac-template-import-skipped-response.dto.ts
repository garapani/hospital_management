import { ApiProperty } from '@nestjs/swagger';

export type HsnSacTemplateImportSkipReason =
  | 'already-exists'
  | 'not-found'
  | 'inactive'
  | 'no-rate';

/** One requested template code that was not imported, with a machine-readable reason. */
export class HsnSacTemplateImportSkippedDto {
  @ApiProperty({ type: String })
  code!: string;

  @ApiProperty({
    enum: ['already-exists', 'not-found', 'inactive', 'no-rate'],
    description:
      'already-exists = this tenant already has a catalog entry for the code; not-found = no template with the code; inactive = template entry is deactivated; no-rate = template has no rate version to copy.',
  })
  reason!: HsnSacTemplateImportSkipReason;
}
