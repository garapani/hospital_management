import {
  Body,
  Controller,
  ForbiddenException,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { Request } from 'express';
import { PermissionGuard } from '@hospital/auth-guards';
import {
  DirectoryService,
  DirectoryResolveResult,
} from './directory.service.js';
import { ResolveDirectoryDto } from './dto/resolve-directory.dto.js';
import { ApiOkResponse } from '@nestjs/swagger';
import { DirectoryDirectoryResolveResultResponseDto } from './dto/directory-response.dto.js';

@Controller('directory')
@UseGuards(PermissionGuard)
export class DirectoryController {
  constructor(private readonly directoryService: DirectoryService) {}

  // No @RequirePermission — see DirectoryService.resolve's doc comment. Any authenticated staff
  // request may resolve names for ids it already holds, but patient portal tokens are forbidden.
  @Post('resolve')
  @HttpCode(HttpStatus.OK)
  @ApiOkResponse({ type: DirectoryDirectoryResolveResultResponseDto })
  async resolve(
    @Body() body: ResolveDirectoryDto,
    @Req() req: Request,
  ): Promise<DirectoryResolveResult> {
    const authContext = req.authContext;
    if (
      authContext?.accountType === 'patient' ||
      Boolean(authContext?.patientId) ||
      authContext?.roles?.includes('Patient')
    ) {
      throw new ForbiddenException(
        'Patient portal tokens may not access the staff directory',
      );
    }
    return this.directoryService.resolve(body);
  }
}
