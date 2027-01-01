import { ApiProperty } from '@nestjs/swagger';

export class RoleManagementRoleResponseDto {
  @ApiProperty({ type: String })
  id!: string;

  @ApiProperty({ type: String })
  name!: string;

  @ApiProperty({ type: String })
  description!: string;

  @ApiProperty({ type: Number })
  priority!: number;

  @ApiProperty({ type: Boolean })
  isCrossTenant!: boolean;

  @ApiProperty({ type: Boolean })
  bypassesPermissionChecks!: boolean;

  @ApiProperty({ type: Boolean })
  isActive!: boolean;
}
