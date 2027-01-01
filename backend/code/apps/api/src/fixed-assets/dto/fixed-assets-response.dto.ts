import { ApiProperty } from '@nestjs/swagger';

export class FixedAssetsFixedAssetCategoryResponseDto {
  @ApiProperty({ type: String })
  id!: string;

  @ApiProperty({ type: String })
  name!: string;

  @ApiProperty({ type: Boolean })
  isActive!: boolean;
}

export class FixedAssetsFixedAssetListResponseDtoDataItemDto {
  @ApiProperty({ type: String })
  id!: string;

  @ApiProperty({ type: String })
  assetCode!: string;

  @ApiProperty({ type: String })
  categoryId!: string;

  @ApiProperty({ type: String })
  name!: string;

  @ApiProperty({ type: String, nullable: true })
  description!: string;

  @ApiProperty({ type: String })
  purchaseDate!: string;

  @ApiProperty({ type: Number })
  purchaseCost!: number;

  @ApiProperty({ type: String, nullable: true })
  supplierName!: string;

  @ApiProperty({ type: String, nullable: true })
  departmentId!: string;

  @ApiProperty({ enum: ['In Service', 'Under Repair', 'Retired'] })
  condition!: 'In Service' | 'Under Repair' | 'Retired';

  @ApiProperty({ type: String })
  depreciationMethod!: string;

  @ApiProperty({ type: Number, nullable: true })
  usefulLifeYears!: number;

  @ApiProperty({ type: Number })
  salvageValue!: number;

  @ApiProperty({ type: Boolean })
  isActive!: boolean;
}

export class FixedAssetsFixedAssetListResponseDtoMetaDto {
  @ApiProperty({ type: Number })
  total!: number;

  @ApiProperty({ type: Number })
  page!: number;

  @ApiProperty({ type: Number })
  limit!: number;

  @ApiProperty({ type: Number })
  totalPages!: number;
}

export class FixedAssetsFixedAssetListResponseDto {
  @ApiProperty({
    type: () => [FixedAssetsFixedAssetListResponseDtoDataItemDto],
  })
  data!: FixedAssetsFixedAssetListResponseDtoDataItemDto[];

  @ApiProperty({ type: () => FixedAssetsFixedAssetListResponseDtoMetaDto })
  meta!: FixedAssetsFixedAssetListResponseDtoMetaDto;
}

export class FixedAssetsFixedAssetResponseDto {
  @ApiProperty({ type: String })
  id!: string;

  @ApiProperty({ type: String })
  assetCode!: string;

  @ApiProperty({ type: String })
  categoryId!: string;

  @ApiProperty({ type: String })
  name!: string;

  @ApiProperty({ type: String, nullable: true })
  description!: string;

  @ApiProperty({ type: String })
  purchaseDate!: string;

  @ApiProperty({ type: Number })
  purchaseCost!: number;

  @ApiProperty({ type: String, nullable: true })
  supplierName!: string;

  @ApiProperty({ type: String, nullable: true })
  departmentId!: string;

  @ApiProperty({ enum: ['In Service', 'Under Repair', 'Retired'] })
  condition!: 'In Service' | 'Under Repair' | 'Retired';

  @ApiProperty({ type: String })
  depreciationMethod!: string;

  @ApiProperty({ type: Number, nullable: true })
  usefulLifeYears!: number;

  @ApiProperty({ type: Number })
  salvageValue!: number;

  @ApiProperty({ type: Boolean })
  isActive!: boolean;
}

export class FixedAssetsFixedAssetValuationResponseDto {
  @ApiProperty({ type: Number })
  purchaseCost!: number;

  @ApiProperty({ type: Number })
  salvageValue!: number;

  @ApiProperty({ type: Number, nullable: true })
  usefulLifeYears!: number;

  @ApiProperty({ type: Number })
  monthsInService!: number;

  @ApiProperty({ type: Number, nullable: true })
  annualDepreciation!: number;

  @ApiProperty({ type: Number })
  accumulatedDepreciation!: number;

  @ApiProperty({ type: Number })
  bookValue!: number;
}

export class FixedAssetsAssetDepreciationEntryResponseDto {
  @ApiProperty({ type: String })
  id!: string;

  @ApiProperty({ type: String })
  assetId!: string;

  @ApiProperty({ type: Number })
  periodMonth!: number;

  @ApiProperty({ type: Number })
  periodYear!: number;

  @ApiProperty({ type: Number })
  depreciationAmount!: number;

  @ApiProperty({ type: Number })
  accumulatedDepreciation!: number;

  @ApiProperty({ type: Number })
  bookValue!: number;

  @ApiProperty({ type: String })
  accruedBy!: string;

  @ApiProperty({ type: String, required: false })
  createdAt?: string;

  @ApiProperty({ type: String, required: false })
  updatedAt?: string;
}

export class FixedAssetsAssetDepreciationEntryListResponseDtoDataItemDto {
  @ApiProperty({ type: String })
  id!: string;

  @ApiProperty({ type: String })
  assetId!: string;

  @ApiProperty({ type: Number })
  periodMonth!: number;

  @ApiProperty({ type: Number })
  periodYear!: number;

  @ApiProperty({ type: Number })
  depreciationAmount!: number;

  @ApiProperty({ type: Number })
  accumulatedDepreciation!: number;

  @ApiProperty({ type: Number })
  bookValue!: number;

  @ApiProperty({ type: String })
  accruedBy!: string;

  @ApiProperty({ type: String, required: false })
  createdAt?: string;

  @ApiProperty({ type: String, required: false })
  updatedAt?: string;
}

export class FixedAssetsAssetDepreciationEntryListResponseDtoMetaDto {
  @ApiProperty({ type: Number })
  total!: number;

  @ApiProperty({ type: Number })
  page!: number;

  @ApiProperty({ type: Number })
  limit!: number;

  @ApiProperty({ type: Number })
  totalPages!: number;
}

export class FixedAssetsAssetDepreciationEntryListResponseDto {
  @ApiProperty({
    type: () => [FixedAssetsAssetDepreciationEntryListResponseDtoDataItemDto],
  })
  data!: FixedAssetsAssetDepreciationEntryListResponseDtoDataItemDto[];

  @ApiProperty({
    type: () => FixedAssetsAssetDepreciationEntryListResponseDtoMetaDto,
  })
  meta!: FixedAssetsAssetDepreciationEntryListResponseDtoMetaDto;
}
