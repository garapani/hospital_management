import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  NotFoundException,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { PermissionGuard, RequirePermission } from '@hospital/auth-guards';
import { Account } from './entities/account.entity.js';
import { AccountsService } from './accounts.service.js';
import {
  CreateAccountDto,
  ChangeOwnPasswordDto,
  ResetPasswordDto,
} from './dto/create-account.dto.js';
import { AssignRoleDto } from './dto/assign-role.dto.js';
import { SetWardDto } from './dto/set-ward.dto.js';
import {
  DirectoryQueryDto,
  ListAccountsQueryDto,
} from './dto/accounts-query.dto.js';
import { ApiOkResponse, ApiCreatedResponse } from '@nestjs/swagger';
import {
  AccountsListResponseDto,
  AccountsUserWithRolesResponseDto,
  AccountsCreateUserResultResponseDto,
  AccountsUserResponseDto,
  AccountsResetPasswordResponseDto,
  AccountsUserRoleResponseDto,
  AccountsRoleDtoResponseDto,
  AccountsDirectoryEntryResponseDto,
  AccountsRevokeRoleResponseDto,
} from './dto/accounts-response.dto.js';

const REQUIRED_PERMISSION = 'identity.accounts.manage';
const DIRECTORY_PERMISSION = 'identity.accounts.directory';

function toAccountResponse(account: Account): Omit<Account, 'passwordHash'> {
  const { passwordHash: _passwordHash, ...rest } = account;
  return rest;
}

@Controller('accounts')
@UseGuards(PermissionGuard)
export class AccountsController {
  constructor(private readonly accountsService: AccountsService) {}

  @Post()
  @RequirePermission(REQUIRED_PERMISSION)
  @HttpCode(HttpStatus.CREATED)
  @ApiCreatedResponse({ type: AccountsCreateUserResultResponseDto })
  async create(@Body() body: CreateAccountDto) {
    // needsPasswordUpdate is decided by the service (true when the initial password was
    // generated, false when the admin supplied one). A generated password is returned once.
    // allowPlatformRole is an internal seed-only escape hatch — force it off here so a forged
    // request body can never create a Super Admin account.
    const account = await this.accountsService.createStaffAccount({
      ...body,
      allowPlatformRole: false,
    });
    const { initialPassword, ...rest } = account;
    return { ...toAccountResponse(rest as Account), initialPassword };
  }

  /** Self-service password change — auth-only (no permission), for the must-change flow. */
  @Post('me/password')
  @HttpCode(HttpStatus.OK)
  async changeOwnPassword(@Body() body: ChangeOwnPasswordDto) {
    await this.accountsService.changeOwnPassword(
      body.currentPassword,
      body.newPassword,
    );
    return { success: true };
  }

  @Get('roles')
  @RequirePermission(REQUIRED_PERMISSION)
  @ApiOkResponse({ type: AccountsRoleDtoResponseDto, isArray: true })
  async listRoles() {
    const roles = await this.accountsService.listRoles();
    return roles.map((r) => ({ name: r.name, description: r.description }));
  }

  /**
   * Minimal-field staff lookup (id/displayName/username only — no email, lock state, etc.) so a
   * screen that needs to pick "which doctor" doesn't need identity.accounts.manage, an
   * admin-only permission Receptionist/Doctor don't hold. Gated separately from the full account
   * list for exactly that reason.
   */
  @Get('directory')
  @RequirePermission(DIRECTORY_PERMISSION)
  @ApiOkResponse({ type: AccountsDirectoryEntryResponseDto, isArray: true })
  async listDirectory(@Query() query: DirectoryQueryDto) {
    return this.accountsService.listDirectory(query.role);
  }

  @Get()
  @RequirePermission(REQUIRED_PERMISSION)
  @ApiOkResponse({ type: AccountsListResponseDto })
  async list(@Query() query: ListAccountsQueryDto) {
    const parsedLimit = query.limit ?? 50;
    const parsedOffset = query.offset ?? 0;
    // { items, total } so the frontend can paginate server-side — a hospital with >100 staff
    // previously had no way to see past the first (uncapped-at-100) page (MVP module pass,
    // 2026-08-30; same shape as the reporting list endpoints).
    const { items, total } = await this.accountsService.listAccounts(
      parsedLimit,
      parsedOffset,
    );
    return { items: items.map(toAccountResponse), total };
  }

  @Get(':id')
  @RequirePermission(REQUIRED_PERMISSION)
  @ApiOkResponse({ type: AccountsUserWithRolesResponseDto })
  async getOne(@Param('id') id: string) {
    const found = await this.accountsService.getAccountWithRoles(id);
    if (!found) {
      throw new NotFoundException(`Account ${id} not found`);
    }
    return {
      account: toAccountResponse(found.account),
      roleIds: found.roleIds,
      roleNames: found.roleNames,
      assignments: found.assignments,
    };
  }

  @Patch(':id/deactivate')
  @RequirePermission(REQUIRED_PERMISSION)
  @ApiOkResponse({ type: AccountsUserResponseDto })
  async deactivate(@Param('id') id: string) {
    const account = await this.accountsService.deactivateAccount(id);
    return toAccountResponse(account);
  }

  @Patch(':id/reactivate')
  @RequirePermission(REQUIRED_PERMISSION)
  @ApiOkResponse({ type: AccountsUserResponseDto })
  async reactivate(@Param('id') id: string) {
    const account = await this.accountsService.reactivateAccount(id);
    return toAccountResponse(account);
  }

  @Patch(':id/unlock')
  @RequirePermission(REQUIRED_PERMISSION)
  @ApiOkResponse({ type: AccountsUserResponseDto })
  async unlock(@Param('id') id: string) {
    const account = await this.accountsService.adminUnlockAccount(id);
    return toAccountResponse(account);
  }

  /** Admin-initiated password reset (forgotten-password recovery). Generates a one-time
   *  initial password when none is supplied; the account must change it on next login. */
  @Post(':id/reset-password')
  @RequirePermission(REQUIRED_PERMISSION)
  @HttpCode(HttpStatus.OK)
  @ApiOkResponse({ type: AccountsResetPasswordResponseDto })
  async resetPassword(
    @Param('id') id: string,
    @Body() body: ResetPasswordDto = {},
  ) {
    const { initialPassword } = await this.accountsService.resetPassword(
      id,
      body.password,
    );
    return initialPassword
      ? { success: true, initialPassword }
      : { success: true };
  }

  /** Assigns or clears (wardId: null) a staff account's ward — see AccountsService.setWard. */
  @Patch(':id/ward')
  @RequirePermission(REQUIRED_PERMISSION)
  @ApiOkResponse({ type: AccountsUserResponseDto })
  async setWard(@Param('id') id: string, @Body() body: SetWardDto) {
    const account = await this.accountsService.setWard(id, body.wardId ?? null);
    return toAccountResponse(account);
  }

  @Post(':id/roles')
  @RequirePermission(REQUIRED_PERMISSION)
  @HttpCode(HttpStatus.CREATED)
  @ApiCreatedResponse({ type: AccountsUserRoleResponseDto })
  async assignRole(@Param('id') id: string, @Body() body: AssignRoleDto) {
    return this.accountsService.assignRole(
      id,
      body.roleName,
      body.startDate ? new Date(body.startDate) : undefined,
      body.endDate ? new Date(body.endDate) : undefined,
    );
  }

  @Delete(':id/roles/:accountRoleId')
  @RequirePermission(REQUIRED_PERMISSION)
  @ApiOkResponse({ type: AccountsRevokeRoleResponseDto })
  async revokeRole(
    @Param('id') id: string,
    @Param('accountRoleId') accountRoleId: string,
  ) {
    await this.accountsService.revokeRoleAssignment(id, accountRoleId);
    return { revoked: true };
  }
}
