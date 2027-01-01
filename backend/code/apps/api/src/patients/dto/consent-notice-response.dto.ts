import { ApiProperty } from '@nestjs/swagger';

export class ConsentNoticeResponseDto {
  @ApiProperty({
    type: String,
    description: 'Version identifier of the current notice',
  })
  version!: string;

  @ApiProperty({ type: String })
  title!: string;

  @ApiProperty({
    type: String,
    description: 'Full DPDP consent notice text shown to the patient',
  })
  body!: string;

  @ApiProperty({
    type: String,
    description:
      'SHA-256 (hex) of the body; matches the noticeContentHash recorded on consents',
  })
  contentHash!: string;

  @ApiProperty({
    type: String,
    description: 'When this version became the current notice (ISO 8601)',
  })
  effectiveFrom!: string;
}
