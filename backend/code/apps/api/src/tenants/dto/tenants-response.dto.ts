import { ApiProperty } from '@nestjs/swagger';

export class TenantsProvisionResultResponseDtoAdminCredentialsDto {
  @ApiProperty({ type: String })
  username!: string;

  @ApiProperty({ type: String })
  password!: string;
}

export class TenantsProvisionResultResponseDto {
  @ApiProperty({
    type: () => TenantsProvisionResultResponseDtoAdminCredentialsDto,
  })
  adminCredentials!: TenantsProvisionResultResponseDtoAdminCredentialsDto;

  @ApiProperty({ type: String })
  hospitalId!: string;

  @ApiProperty({ type: String })
  hospitalName!: string;

  @ApiProperty({ enum: ['active', 'suspended', 'archived'] })
  status!: 'active' | 'suspended' | 'archived';

  @ApiProperty({ type: String })
  packageCode!: string;

  @ApiProperty({ type: String })
  createdAt!: string;

  @ApiProperty({ type: String })
  updatedAt!: string;
}

export class TenantsTenantResponseDto {
  @ApiProperty({ type: String })
  hospitalId!: string;

  @ApiProperty({ type: String })
  hospitalName!: string;

  @ApiProperty({ enum: ['active', 'suspended', 'archived'] })
  status!: 'active' | 'suspended' | 'archived';

  @ApiProperty({ type: String })
  packageCode!: string;

  @ApiProperty({ type: String })
  createdAt!: string;

  @ApiProperty({ type: String })
  updatedAt!: string;
}

export class TenantsTenantListResponseDtoDataItemDto {
  @ApiProperty({ type: String })
  hospitalId!: string;

  @ApiProperty({ type: String })
  hospitalName!: string;

  @ApiProperty({ enum: ['active', 'suspended', 'archived'] })
  status!: 'active' | 'suspended' | 'archived';

  @ApiProperty({ type: String })
  packageCode!: string;

  @ApiProperty({ type: String })
  createdAt!: string;

  @ApiProperty({ type: String })
  updatedAt!: string;
}

export class TenantsTenantListResponseDtoMetaDto {
  @ApiProperty({ type: Number })
  total!: number;

  @ApiProperty({ type: Number })
  page!: number;

  @ApiProperty({ type: Number })
  limit!: number;

  @ApiProperty({ type: Number })
  totalPages!: number;
}

export class TenantsTenantListResponseDto {
  @ApiProperty({ type: () => [TenantsTenantListResponseDtoDataItemDto] })
  data!: TenantsTenantListResponseDtoDataItemDto[];

  @ApiProperty({ type: () => TenantsTenantListResponseDtoMetaDto })
  meta!: TenantsTenantListResponseDtoMetaDto;
}

export class TenantsPurgeResponseDto {
  @ApiProperty({ type: String })
  purged!: string;
}

export class TenantsTenantRoleOptionResponseDto {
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
  enabled!: boolean;
}
