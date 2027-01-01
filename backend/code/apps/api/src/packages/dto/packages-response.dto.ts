import { ApiProperty } from '@nestjs/swagger';

export class PackagesPackageResponseDto {
  @ApiProperty({ type: String })
  code!: string;

  @ApiProperty({ type: String })
  name!: string;

  @ApiProperty({ type: String, nullable: true })
  description!: string;

  @ApiProperty({ type: [String] })
  modules!: string[];

  @ApiProperty({ type: [String] })
  defaultRoleNames!: string[];

  @ApiProperty({ type: String })
  createdAt!: string;
}
