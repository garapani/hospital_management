import { ApiProperty } from '@nestjs/swagger';

export class PlatformBrandingTenantBrandingResponseDto {
  @ApiProperty({ type: String, nullable: true })
  displayName!: string;

  @ApiProperty({ type: String, nullable: true })
  primaryColor!: string;

  @ApiProperty({ type: String, nullable: true })
  logoUrl!: string;

  @ApiProperty({ type: String, nullable: true })
  tagline!: string;

  @ApiProperty({ type: String, nullable: true })
  description!: string;

  @ApiProperty({ type: String, nullable: true })
  footerText!: string;

  @ApiProperty({ type: String, nullable: true })
  supportText!: string;
}
