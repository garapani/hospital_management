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

export class LabCatalogLabTestComponentResponseDto {
  @ApiProperty({ type: String })
  id!: string;

  @ApiProperty({ type: String })
  testId!: string;

  @ApiProperty({ type: String })
  name!: string;

  @ApiProperty({ type: String, nullable: true })
  unit!: string;

  @ApiProperty({ type: String, nullable: true })
  referenceRangeLow!: string;

  @ApiProperty({ type: String, nullable: true })
  referenceRangeHigh!: string;

  @ApiProperty({ type: String, nullable: true })
  referenceRangeText!: string;

  @ApiProperty({ type: Number })
  displaySequence!: number;

  @ApiProperty({ type: String })
  createdAt!: string;

  @ApiProperty({ type: String })
  updatedAt!: string;
}
