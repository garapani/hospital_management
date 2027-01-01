import { ApiProperty } from '@nestjs/swagger';

export class RadiologyCatalogRadiologyImagingTypeResponseDto {
  @ApiProperty({ type: String })
  id!: string;

  @ApiProperty({ type: String })
  name!: string;

  @ApiProperty({ type: String })
  procedureCoding!: string;

  @ApiProperty({ type: Number })
  displaySequence!: number;

  @ApiProperty({ type: String })
  createdAt!: string;

  @ApiProperty({ type: String })
  updatedAt!: string;
}

export class RadiologyCatalogRadiologyImagingItemResponseDto {
  @ApiProperty({ type: String })
  id!: string;

  @ApiProperty({ type: String })
  imagingTypeId!: string;

  @ApiProperty({ type: String })
  name!: string;

  @ApiProperty({ type: String })
  procedureCode!: string;

  @ApiProperty({ type: Number })
  displaySequence!: number;

  @ApiProperty({ type: Number })
  price!: number;

  @ApiProperty({ type: String })
  hsnSacCode!: string;

  @ApiProperty({ type: Boolean })
  isActive!: boolean;

  @ApiProperty({ type: String })
  createdAt!: string;

  @ApiProperty({ type: String })
  updatedAt!: string;
}
