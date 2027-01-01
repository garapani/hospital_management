import { ApiProperty } from '@nestjs/swagger';

export class LabCatalogLabTestCategoryResponseDto {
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

export class LabCatalogLabTestResponseDto {
  @ApiProperty({ type: String })
  id!: string;

  @ApiProperty({ type: String })
  categoryId!: string;

  @ApiProperty({ type: String })
  name!: string;

  @ApiProperty({ type: String })
  code!: string;

  @ApiProperty({ type: String })
  specimenType!: string;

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

export class LabCatalogLabTestComponentResponseDto {
  @ApiProperty({ type: String })
  id!: string;

  @ApiProperty({ type: String })
  testId!: string;

  @ApiProperty({ type: String })
  name!: string;

  @ApiProperty({ type: String })
  unit!: string;

  @ApiProperty({ type: String })
  referenceRangeLow!: string;

  @ApiProperty({ type: String })
  referenceRangeHigh!: string;

  @ApiProperty({ type: String })
  referenceRangeText!: string;

  @ApiProperty({ type: Number })
  displaySequence!: number;

  @ApiProperty({ type: String })
  createdAt!: string;

  @ApiProperty({ type: String })
  updatedAt!: string;
}
