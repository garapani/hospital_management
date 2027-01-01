import { ApiProperty } from '@nestjs/swagger';

export class RadiologyCatalogRadiologyImagingTypeResponseDto {
  @ApiProperty({ type: String })
  id!: string;

  @ApiProperty({ type: String })
  name!: string;

  @ApiProperty({ type: String, nullable: true })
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

  @ApiProperty({ type: String, nullable: true })
  procedureCode!: string;

  @ApiProperty({ type: Number })
  displaySequence!: number;

  @ApiProperty({ type: Number, nullable: true })
  price!: number;

  @ApiProperty({ type: String, nullable: true })
  hsnSacCode!: string;

  @ApiProperty({ type: Boolean })
  isActive!: boolean;

  @ApiProperty({ type: String })
  createdAt!: string;

  @ApiProperty({ type: String })
  updatedAt!: string;
}
