import { ApiProperty } from '@nestjs/swagger';

export class FractionFractionRuleListResponseDtoDataItemDto {
  @ApiProperty({ type: String })
  id!: string;

  @ApiProperty({ type: String })
  doctorId!: string;

  @ApiProperty({ type: String, nullable: true })
  departmentId!: string;

  @ApiProperty({ type: Number })
  fractionPercent!: number;

  @ApiProperty({ type: Boolean })
  isActive!: boolean;
}

export class FractionFractionRuleListResponseDto {
  @ApiProperty({ type: () => [FractionFractionRuleListResponseDtoDataItemDto] })
  data!: FractionFractionRuleListResponseDtoDataItemDto[];

  @ApiProperty({ type: Number })
  total!: number;
}

export class FractionFractionRuleResponseDto {
  @ApiProperty({ type: String })
  id!: string;

  @ApiProperty({ type: String })
  doctorId!: string;

  @ApiProperty({ type: String, nullable: true })
  departmentId!: string;

  @ApiProperty({ type: Number })
  fractionPercent!: number;

  @ApiProperty({ type: Boolean })
  isActive!: boolean;
}

export class FractionFractionEntryListResponseDtoDataItemDto {
  @ApiProperty({ type: String })
  id!: string;

  @ApiProperty({ type: String })
  invoiceId!: string;

  @ApiProperty({ type: String })
  doctorId!: string;

  @ApiProperty({ type: Number })
  fractionPercent!: number;

  @ApiProperty({ type: Number })
  baseAmount!: number;

  @ApiProperty({ type: Number })
  shareAmount!: number;

  @ApiProperty({ type: String })
  recordedBy!: string;

  @ApiProperty({ type: String })
  createdAt!: string;
}

export class FractionFractionEntryListResponseDto {
  @ApiProperty({
    type: () => [FractionFractionEntryListResponseDtoDataItemDto],
  })
  data!: FractionFractionEntryListResponseDtoDataItemDto[];

  @ApiProperty({ type: Number })
  total!: number;
}

export class FractionFractionEntryResponseDto {
  @ApiProperty({ type: String })
  id!: string;

  @ApiProperty({ type: String })
  invoiceId!: string;

  @ApiProperty({ type: String })
  doctorId!: string;

  @ApiProperty({ type: Number })
  fractionPercent!: number;

  @ApiProperty({ type: Number })
  baseAmount!: number;

  @ApiProperty({ type: Number })
  shareAmount!: number;

  @ApiProperty({ type: String })
  recordedBy!: string;

  @ApiProperty({ type: String })
  createdAt!: string;
}
