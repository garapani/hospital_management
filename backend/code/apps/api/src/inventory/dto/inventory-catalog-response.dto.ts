import { ApiProperty } from '@nestjs/swagger';

export class InventoryCatalogInventoryItemCategoryResponseDto {
  @ApiProperty({ type: String })
  id!: string;

  @ApiProperty({ type: String })
  name!: string;

  @ApiProperty({ type: Number })
  displaySequence!: number;

  @ApiProperty({ type: String })
  createdAt!: string;

  @ApiProperty({ type: String })
  updatedAt!: string;
}

export class InventoryCatalogInventoryItemSubCategoryListResponseDtoDataItemDto {
  @ApiProperty({ type: String })
  id!: string;

  @ApiProperty({ type: String })
  categoryId!: string;

  @ApiProperty({ type: String })
  name!: string;

  @ApiProperty({ type: Boolean })
  isConsumable!: boolean;

  @ApiProperty({ type: String })
  createdAt!: string;

  @ApiProperty({ type: String })
  updatedAt!: string;
}

export class InventoryCatalogInventoryItemSubCategoryListResponseDtoMetaDto {
  @ApiProperty({ type: Number })
  total!: number;

  @ApiProperty({ type: Number })
  page!: number;

  @ApiProperty({ type: Number })
  limit!: number;

  @ApiProperty({ type: Number })
  totalPages!: number;
}

export class InventoryCatalogInventoryItemSubCategoryListResponseDto {
  @ApiProperty({
    type: () => [
      InventoryCatalogInventoryItemSubCategoryListResponseDtoDataItemDto,
    ],
  })
  data!: InventoryCatalogInventoryItemSubCategoryListResponseDtoDataItemDto[];

  @ApiProperty({
    type: () => InventoryCatalogInventoryItemSubCategoryListResponseDtoMetaDto,
  })
  meta!: InventoryCatalogInventoryItemSubCategoryListResponseDtoMetaDto;
}

export class InventoryCatalogInventoryItemSubCategoryResponseDto {
  @ApiProperty({ type: String })
  id!: string;

  @ApiProperty({ type: String })
  categoryId!: string;

  @ApiProperty({ type: String })
  name!: string;

  @ApiProperty({ type: Boolean })
  isConsumable!: boolean;

  @ApiProperty({ type: String })
  createdAt!: string;

  @ApiProperty({ type: String })
  updatedAt!: string;
}

export class InventoryCatalogInventoryItemListResponseDtoDataItemDto {
  @ApiProperty({ type: String })
  id!: string;

  @ApiProperty({ type: String })
  subCategoryId!: string;

  @ApiProperty({ type: String })
  name!: string;

  @ApiProperty({ type: String })
  code!: string;

  @ApiProperty({ type: String })
  unitOfMeasure!: string;

  @ApiProperty({ type: String })
  reorderLevel!: string;

  @ApiProperty({ type: String })
  minimumStock!: string;

  @ApiProperty({ type: Number, nullable: true })
  salePrice!: number;

  @ApiProperty({ type: String, nullable: true })
  hsnSacCode!: string;

  @ApiProperty({ type: String })
  createdAt!: string;

  @ApiProperty({ type: String })
  updatedAt!: string;
}

export class InventoryCatalogInventoryItemListResponseDtoMetaDto {
  @ApiProperty({ type: Number })
  total!: number;

  @ApiProperty({ type: Number })
  page!: number;

  @ApiProperty({ type: Number })
  limit!: number;

  @ApiProperty({ type: Number })
  totalPages!: number;
}

export class InventoryCatalogInventoryItemListResponseDto {
  @ApiProperty({
    type: () => [InventoryCatalogInventoryItemListResponseDtoDataItemDto],
  })
  data!: InventoryCatalogInventoryItemListResponseDtoDataItemDto[];

  @ApiProperty({
    type: () => InventoryCatalogInventoryItemListResponseDtoMetaDto,
  })
  meta!: InventoryCatalogInventoryItemListResponseDtoMetaDto;
}

export class InventoryCatalogInventoryItemResponseDto {
  @ApiProperty({ type: String })
  id!: string;

  @ApiProperty({ type: String })
  subCategoryId!: string;

  @ApiProperty({ type: String })
  name!: string;

  @ApiProperty({ type: String })
  code!: string;

  @ApiProperty({ type: String })
  unitOfMeasure!: string;

  @ApiProperty({ type: String })
  reorderLevel!: string;

  @ApiProperty({ type: String })
  minimumStock!: string;

  @ApiProperty({ type: Number, nullable: true })
  salePrice!: number;

  @ApiProperty({ type: String, nullable: true })
  hsnSacCode!: string;

  @ApiProperty({ type: String })
  createdAt!: string;

  @ApiProperty({ type: String })
  updatedAt!: string;
}

export class InventoryCatalogInventoryVendorListResponseDtoDataItemDto {
  @ApiProperty({ type: String })
  id!: string;

  @ApiProperty({ type: String })
  name!: string;

  @ApiProperty({ type: String, nullable: true })
  contactPerson!: string;

  @ApiProperty({ type: String, nullable: true })
  phone!: string;

  @ApiProperty({ type: String, nullable: true })
  address!: string;

  @ApiProperty({ type: String })
  createdAt!: string;

  @ApiProperty({ type: String })
  updatedAt!: string;
}

export class InventoryCatalogInventoryVendorListResponseDtoMetaDto {
  @ApiProperty({ type: Number })
  total!: number;

  @ApiProperty({ type: Number })
  page!: number;

  @ApiProperty({ type: Number })
  limit!: number;

  @ApiProperty({ type: Number })
  totalPages!: number;
}

export class InventoryCatalogInventoryVendorListResponseDto {
  @ApiProperty({
    type: () => [InventoryCatalogInventoryVendorListResponseDtoDataItemDto],
  })
  data!: InventoryCatalogInventoryVendorListResponseDtoDataItemDto[];

  @ApiProperty({
    type: () => InventoryCatalogInventoryVendorListResponseDtoMetaDto,
  })
  meta!: InventoryCatalogInventoryVendorListResponseDtoMetaDto;
}

export class InventoryCatalogInventoryVendorResponseDto {
  @ApiProperty({ type: String })
  id!: string;

  @ApiProperty({ type: String })
  name!: string;

  @ApiProperty({ type: String, nullable: true })
  contactPerson!: string;

  @ApiProperty({ type: String, nullable: true })
  phone!: string;

  @ApiProperty({ type: String, nullable: true })
  address!: string;

  @ApiProperty({ type: String })
  createdAt!: string;

  @ApiProperty({ type: String })
  updatedAt!: string;
}
