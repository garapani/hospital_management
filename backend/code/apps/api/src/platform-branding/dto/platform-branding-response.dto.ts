import { ApiProperty } from '@nestjs/swagger';

export class PlatformBrandingTenantBrandingResponseDto {
  @ApiProperty({ type: String })
  displayName!: string;

  @ApiProperty({ type: String })
  primaryColor!: string;

  @ApiProperty({ type: String })
  logoUrl!: string;

  @ApiProperty({ type: String })
  tagline!: string;

  @ApiProperty({ type: String })
  description!: string;

  @ApiProperty({ type: String })
  footerText!: string;

  @ApiProperty({ type: String })
  supportText!: string;
}
