import { ApiProperty } from '@nestjs/swagger';

export class AccountsListResponseDtoItemsItemDto {
  @ApiProperty({ type: String })
  id!: string;

  @ApiProperty({ enum: ['staff', 'patient'] })
  accountType!: 'staff' | 'patient';

  @ApiProperty({ type: String })
  username!: string;

  @ApiProperty({ type: String })
  email!: string;

  @ApiProperty({ type: String })
  displayName!: string;

  @ApiProperty({ type: Boolean })
  isActive!: boolean;

  @ApiProperty({ type: Boolean })
  needsPasswordUpdate!: boolean;

  @ApiProperty({ type: Number })
  failedLoginAttempts!: number;

  @ApiProperty({ type: String, nullable: true })
  lockedUntil!: string;

  @ApiProperty({ type: String })
  createdAt!: string;

  @ApiProperty({ type: String, nullable: true })
  wardId!: string;
}

export class AccountsListResponseDto {
  @ApiProperty({ type: () => [AccountsListResponseDtoItemsItemDto] })
  items!: AccountsListResponseDtoItemsItemDto[];

  @ApiProperty({ type: Number })
  total!: number;
}

export class AccountsUserWithRolesResponseDtoAccountDto {
  @ApiProperty({ type: String })
  id!: string;

  @ApiProperty({ enum: ['staff', 'patient'] })
  accountType!: 'staff' | 'patient';

  @ApiProperty({ type: String })
  username!: string;

  @ApiProperty({ type: String })
  email!: string;

  @ApiProperty({ type: String })
  displayName!: string;

  @ApiProperty({ type: Boolean })
  isActive!: boolean;

  @ApiProperty({ type: Boolean })
  needsPasswordUpdate!: boolean;

  @ApiProperty({ type: Number })
  failedLoginAttempts!: number;

  @ApiProperty({ type: String, nullable: true })
  lockedUntil!: string;

  @ApiProperty({ type: String })
  createdAt!: string;

  @ApiProperty({ type: String, nullable: true })
  wardId!: string;
}

export class AccountsUserWithRolesResponseDtoAssignmentsItemDto {
  @ApiProperty({ type: String })
  id!: string;

  @ApiProperty({ type: String })
  roleId!: string;

  @ApiProperty({ type: String })
  roleName!: string;
}

export class AccountsUserWithRolesResponseDto {
  @ApiProperty({ type: () => AccountsUserWithRolesResponseDtoAccountDto })
  account!: AccountsUserWithRolesResponseDtoAccountDto;

  @ApiProperty({ type: [String] })
  roleIds!: string[];

  @ApiProperty({ type: [String] })
  roleNames!: string[];

  @ApiProperty({
    type: () => [AccountsUserWithRolesResponseDtoAssignmentsItemDto],
  })
  assignments!: AccountsUserWithRolesResponseDtoAssignmentsItemDto[];
}

export class AccountsCreateUserResultResponseDto {
  @ApiProperty({ type: String })
  id!: string;

  @ApiProperty({ enum: ['staff', 'patient'] })
  accountType!: 'staff' | 'patient';

  @ApiProperty({ type: String })
  username!: string;

  @ApiProperty({ type: String })
  email!: string;

  @ApiProperty({ type: String })
  displayName!: string;

  @ApiProperty({ type: Boolean })
  isActive!: boolean;

  @ApiProperty({ type: Boolean })
  needsPasswordUpdate!: boolean;

  @ApiProperty({ type: Number })
  failedLoginAttempts!: number;

  @ApiProperty({ type: String, nullable: true })
  lockedUntil!: string;

  @ApiProperty({ type: String })
  createdAt!: string;

  @ApiProperty({ type: String, nullable: true })
  wardId!: string;

  @ApiProperty({ type: String, required: false })
  initialPassword?: string;
}

export class AccountsUserResponseDto {
  @ApiProperty({ type: String })
  id!: string;

  @ApiProperty({ enum: ['staff', 'patient'] })
  accountType!: 'staff' | 'patient';

  @ApiProperty({ type: String })
  username!: string;

  @ApiProperty({ type: String })
  email!: string;

  @ApiProperty({ type: String })
  displayName!: string;

  @ApiProperty({ type: Boolean })
  isActive!: boolean;

  @ApiProperty({ type: Boolean })
  needsPasswordUpdate!: boolean;

  @ApiProperty({ type: Number })
  failedLoginAttempts!: number;

  @ApiProperty({ type: String, nullable: true })
  lockedUntil!: string;

  @ApiProperty({ type: String })
  createdAt!: string;

  @ApiProperty({ type: String, nullable: true })
  wardId!: string;
}

export class AccountsResetPasswordResponseDto {
  @ApiProperty({ type: Boolean })
  success!: boolean;

  @ApiProperty({ type: String, required: false })
  initialPassword?: string;
}

export class AccountsUserRoleResponseDto {
  @ApiProperty({ type: String })
  id!: string;

  @ApiProperty({ type: String })
  roleId!: string;

  @ApiProperty({ type: String, nullable: true })
  startDate!: string;

  @ApiProperty({ type: String, nullable: true })
  endDate!: string;

  @ApiProperty({ type: Boolean })
  isActive!: boolean;
}

export class AccountsRoleDtoResponseDto {
  @ApiProperty({ type: String })
  name!: string;

  @ApiProperty({ type: String })
  description!: string;
}

export class AccountsDirectoryEntryResponseDto {
  @ApiProperty({ type: String })
  id!: string;

  @ApiProperty({ type: String })
  displayName!: string;

  @ApiProperty({ type: String, nullable: true })
  username!: string;
}

/**
 * `DELETE /accounts/:id/roles/:accountRoleId` returns this confirmation body. The staff console
 * types the call as `void` and ignores it, but the endpoint still has a real JSON response.
 */
export class AccountsRevokeRoleResponseDto {
  @ApiProperty({ type: Boolean })
  revoked!: boolean;
}
