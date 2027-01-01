import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { PermissionGuard, RequirePermission } from '@hospital/auth-guards';
import { PaginationQueryDto } from '@hospital/pagination';
import { InventoryCatalogService } from './inventory-catalog.service.js';
import { CreateInventoryItemCategoryDto } from './dto/create-inventory-item-category.dto.js';
import { CreateInventoryItemSubCategoryDto } from './dto/create-inventory-item-sub-category.dto.js';
import { CreateInventoryItemDto } from './dto/create-inventory-item.dto.js';
import { CreateInventoryVendorDto } from './dto/create-inventory-vendor.dto.js';
import { UpdateInventoryItemDto } from './dto/update-inventory-item.dto.js';
import { UpdateInventoryItemPriceDto } from './dto/update-price.dto.js';
import { ApiOkResponse, ApiCreatedResponse } from '@nestjs/swagger';
import {
  InventoryCatalogInventoryItemCategoryResponseDto,
  InventoryCatalogInventoryItemSubCategoryListResponseDto,
  InventoryCatalogInventoryItemSubCategoryResponseDto,
  InventoryCatalogInventoryItemListResponseDto,
  InventoryCatalogInventoryItemResponseDto,
  InventoryCatalogInventoryVendorListResponseDto,
  InventoryCatalogInventoryVendorResponseDto,
} from './dto/inventory-catalog-response.dto.js';

@Controller('inventory')
@UseGuards(PermissionGuard)
export class InventoryCatalogController {
  constructor(
    private readonly inventoryCatalogService: InventoryCatalogService,
  ) {}

  @Post('categories')
  @RequirePermission('inventory.catalog.manage')
  @ApiCreatedResponse({
    type: InventoryCatalogInventoryItemCategoryResponseDto,
  })
  async createCategory(@Body() dto: CreateInventoryItemCategoryDto) {
    return this.inventoryCatalogService.createCategory(dto);
  }

  @Get('categories')
  @RequirePermission('inventory.read')
  @ApiOkResponse({
    type: InventoryCatalogInventoryItemCategoryResponseDto,
    isArray: true,
  })
  async listCategories() {
    return this.inventoryCatalogService.listCategories();
  }

  @Post('sub-categories')
  @RequirePermission('inventory.catalog.manage')
  @ApiCreatedResponse({
    type: InventoryCatalogInventoryItemSubCategoryResponseDto,
  })
  async createSubCategory(@Body() dto: CreateInventoryItemSubCategoryDto) {
    return this.inventoryCatalogService.createSubCategory(dto);
  }

  @Get('categories/:categoryId/sub-categories')
  @RequirePermission('inventory.read')
  @ApiOkResponse({
    type: InventoryCatalogInventoryItemSubCategoryListResponseDto,
  })
  async listSubCategoriesByCategory(
    @Param('categoryId') categoryId: string,
    @Query() query: PaginationQueryDto,
  ) {
    return this.inventoryCatalogService.listSubCategoriesByCategory(
      categoryId,
      query,
    );
  }

  @Post('items')
  @RequirePermission('inventory.catalog.manage')
  @ApiCreatedResponse({ type: InventoryCatalogInventoryItemResponseDto })
  async createItem(@Body() dto: CreateInventoryItemDto) {
    return this.inventoryCatalogService.createItem(dto);
  }

  @Get('sub-categories/:subCategoryId/items')
  @RequirePermission('inventory.read')
  @ApiOkResponse({ type: InventoryCatalogInventoryItemListResponseDto })
  async listItemsBySubCategory(
    @Param('subCategoryId') subCategoryId: string,
    @Query() query: PaginationQueryDto,
  ) {
    return this.inventoryCatalogService.listItemsBySubCategory(
      subCategoryId,
      query,
    );
  }

  @Get('items/:id')
  @RequirePermission('inventory.read')
  async getItem(@Param('id') id: string) {
    return this.inventoryCatalogService.getItem(id);
  }

  @Patch('items/:id/price')
  @RequirePermission('inventory.catalog.manage')
  async updateItemSalePrice(
    @Param('id') id: string,
    @Body() dto: UpdateInventoryItemPriceDto,
  ) {
    return this.inventoryCatalogService.updateItemSalePrice(id, dto.price);
  }

  @Patch('items/:id')
  @RequirePermission('inventory.catalog.manage')
  @ApiOkResponse({ type: InventoryCatalogInventoryItemResponseDto })
  async updateItem(
    @Param('id') id: string,
    @Body() dto: UpdateInventoryItemDto,
  ) {
    return this.inventoryCatalogService.updateItem(id, dto);
  }

  @Patch('items/:id/deactivate')
  @RequirePermission('inventory.catalog.manage')
  async deactivateItem(@Param('id') id: string) {
    return this.inventoryCatalogService.deactivateItem(id);
  }

  @Patch('items/:id/reactivate')
  @RequirePermission('inventory.catalog.manage')
  async reactivateItem(@Param('id') id: string) {
    return this.inventoryCatalogService.reactivateItem(id);
  }

  @Patch('categories/:id/deactivate')
  @RequirePermission('inventory.catalog.manage')
  async deactivateCategory(@Param('id') id: string) {
    return this.inventoryCatalogService.deactivateCategory(id);
  }

  @Patch('categories/:id/reactivate')
  @RequirePermission('inventory.catalog.manage')
  async reactivateCategory(@Param('id') id: string) {
    return this.inventoryCatalogService.reactivateCategory(id);
  }

  @Patch('sub-categories/:id/deactivate')
  @RequirePermission('inventory.catalog.manage')
  async deactivateSubCategory(@Param('id') id: string) {
    return this.inventoryCatalogService.deactivateSubCategory(id);
  }

  @Patch('sub-categories/:id/reactivate')
  @RequirePermission('inventory.catalog.manage')
  async reactivateSubCategory(@Param('id') id: string) {
    return this.inventoryCatalogService.reactivateSubCategory(id);
  }

  @Patch('vendors/:id/deactivate')
  @RequirePermission('inventory.catalog.manage')
  async deactivateVendor(@Param('id') id: string) {
    return this.inventoryCatalogService.deactivateVendor(id);
  }

  @Patch('vendors/:id/reactivate')
  @RequirePermission('inventory.catalog.manage')
  async reactivateVendor(@Param('id') id: string) {
    return this.inventoryCatalogService.reactivateVendor(id);
  }

  @Post('vendors')
  @RequirePermission('inventory.catalog.manage')
  @ApiCreatedResponse({ type: InventoryCatalogInventoryVendorResponseDto })
  async createVendor(@Body() dto: CreateInventoryVendorDto) {
    return this.inventoryCatalogService.createVendor(dto);
  }

  @Get('vendors')
  @RequirePermission('inventory.read')
  @ApiOkResponse({ type: InventoryCatalogInventoryVendorListResponseDto })
  async listVendors(@Query() query: PaginationQueryDto) {
    return this.inventoryCatalogService.listVendors(query);
  }

  @Get('vendors/:id')
  @RequirePermission('inventory.read')
  async getVendor(@Param('id') id: string) {
    return this.inventoryCatalogService.getVendor(id);
  }
}
