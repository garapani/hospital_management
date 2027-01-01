import {
  Body,
  Controller,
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
import { PaginationQueryDto } from '@hospital/pagination';
import { MasterDataService } from './master-data.service.js';
import { CreateDepartmentDto } from './dto/create-department.dto.js';
import { CreateWardDto } from './dto/create-ward.dto.js';
import { CreateBedDto } from './dto/create-bed.dto.js';
import { ApiOkResponse, ApiCreatedResponse } from '@nestjs/swagger';
import {
  MasterDataDepartmentListResponseDto,
  MasterDataDepartmentResponseDto,
  MasterDataWardListResponseDto,
  MasterDataWardResponseDto,
  MasterDataBedListResponseDto,
  MasterDataBedResponseDto,
} from './dto/master-data-response.dto.js';

const REQUIRED_PERMISSION = 'master-data.manage';
const REQUIRED_READ_PERMISSION = 'master-data.read';

@Controller()
@UseGuards(PermissionGuard)
export class MasterDataController {
  constructor(private readonly masterDataService: MasterDataService) {}

  @Post('departments')
  @RequirePermission(REQUIRED_PERMISSION)
  @HttpCode(HttpStatus.CREATED)
  @ApiCreatedResponse({ type: MasterDataDepartmentResponseDto })
  async createDepartment(@Body() body: CreateDepartmentDto) {
    return this.masterDataService.createDepartment(body);
  }

  @Get('departments')
  @RequirePermission(REQUIRED_READ_PERMISSION)
  @ApiOkResponse({ type: MasterDataDepartmentListResponseDto })
  async listDepartments(@Query() query: PaginationQueryDto) {
    return this.masterDataService.listDepartments(query);
  }

  @Get('departments/:id')
  @RequirePermission(REQUIRED_READ_PERMISSION)
  @ApiOkResponse({ type: MasterDataDepartmentResponseDto })
  async getDepartment(@Param('id') id: string) {
    const department = await this.masterDataService.getDepartment(id);
    if (!department) {
      throw new NotFoundException(`Department ${id} not found`);
    }
    return department;
  }

  @Patch('departments/:id/deactivate')
  @RequirePermission(REQUIRED_PERMISSION)
  @ApiOkResponse({ type: MasterDataDepartmentResponseDto })
  async deactivateDepartment(@Param('id') id: string) {
    return this.masterDataService.deactivateDepartment(id);
  }

  @Patch('departments/:id/reactivate')
  @RequirePermission(REQUIRED_PERMISSION)
  @ApiOkResponse({ type: MasterDataDepartmentResponseDto })
  async reactivateDepartment(@Param('id') id: string) {
    return this.masterDataService.reactivateDepartment(id);
  }

  @Post('wards')
  @RequirePermission(REQUIRED_PERMISSION)
  @HttpCode(HttpStatus.CREATED)
  @ApiCreatedResponse({ type: MasterDataWardResponseDto })
  async createWard(@Body() body: CreateWardDto) {
    return this.masterDataService.createWard(body);
  }

  @Get('wards')
  @RequirePermission(REQUIRED_READ_PERMISSION)
  @ApiOkResponse({ type: MasterDataWardListResponseDto })
  async listWards(@Query() query: PaginationQueryDto) {
    return this.masterDataService.listWards(query);
  }

  @Get('wards/:id')
  @RequirePermission(REQUIRED_READ_PERMISSION)
  @ApiOkResponse({ type: MasterDataWardResponseDto })
  async getWard(@Param('id') id: string) {
    const ward = await this.masterDataService.getWard(id);
    if (!ward) {
      throw new NotFoundException(`Ward ${id} not found`);
    }
    return ward;
  }

  @Patch('wards/:id/deactivate')
  @RequirePermission(REQUIRED_PERMISSION)
  @ApiOkResponse({ type: MasterDataWardResponseDto })
  async deactivateWard(@Param('id') id: string) {
    return this.masterDataService.deactivateWard(id);
  }

  @Patch('wards/:id/reactivate')
  @RequirePermission(REQUIRED_PERMISSION)
  @ApiOkResponse({ type: MasterDataWardResponseDto })
  async reactivateWard(@Param('id') id: string) {
    return this.masterDataService.reactivateWard(id);
  }

  @Post('wards/:wardId/beds')
  @RequirePermission(REQUIRED_PERMISSION)
  @HttpCode(HttpStatus.CREATED)
  @ApiCreatedResponse({ type: MasterDataBedResponseDto })
  async createBed(@Param('wardId') wardId: string, @Body() body: CreateBedDto) {
    return this.masterDataService.createBed({ ...body, wardId });
  }

  @Get('wards/:wardId/beds')
  @RequirePermission(REQUIRED_READ_PERMISSION)
  @ApiOkResponse({ type: MasterDataBedListResponseDto })
  async listBedsByWard(
    @Param('wardId') wardId: string,
    @Query() query: PaginationQueryDto,
  ) {
    return this.masterDataService.listBedsByWard(wardId, query);
  }

  @Get('beds/:id')
  @RequirePermission(REQUIRED_READ_PERMISSION)
  @ApiOkResponse({ type: MasterDataBedResponseDto })
  async getBed(@Param('id') id: string) {
    const bed = await this.masterDataService.getBed(id);
    if (!bed) {
      throw new NotFoundException(`Bed ${id} not found`);
    }
    return bed;
  }

  @Patch('beds/:id/deactivate')
  @RequirePermission(REQUIRED_PERMISSION)
  @ApiOkResponse({ type: MasterDataBedResponseDto })
  async deactivateBed(@Param('id') id: string) {
    return this.masterDataService.deactivateBed(id);
  }

  @Patch('beds/:id/reactivate')
  @RequirePermission(REQUIRED_PERMISSION)
  @ApiOkResponse({ type: MasterDataBedResponseDto })
  async reactivateBed(@Param('id') id: string) {
    return this.masterDataService.reactivateBed(id);
  }
}
