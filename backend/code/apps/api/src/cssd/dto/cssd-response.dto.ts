import { ApiProperty } from '@nestjs/swagger';

export class CssdCssdInstrumentResponseDto {
  @ApiProperty({ type: String })
  id!: string;

  @ApiProperty({ type: String })
  code!: string;

  @ApiProperty({ type: String })
  name!: string;

  @ApiProperty({ type: String })
  category!: string;

  @ApiProperty({ type: Number })
  quantity!: number;

  @ApiProperty({ type: Boolean })
  isActive!: boolean;
}

export class CssdCssdSterilizationCycleListResponseDtoDataItemDto {
  @ApiProperty({ type: String })
  id!: string;

  @ApiProperty({ type: String })
  instrumentId!: string;

  @ApiProperty({ enum: ['Steam', 'ETO', 'Chemical'] })
  method!: 'Steam' | 'ETO' | 'Chemical';

  @ApiProperty({ type: String })
  startedAt!: string;

  @ApiProperty({ type: String })
  completedAt!: string;

  @ApiProperty({ enum: ['InProgress', 'Completed', 'Failed'] })
  status!: 'InProgress' | 'Completed' | 'Failed';

  @ApiProperty({ type: String })
  sterileExpiryAt!: string;

  @ApiProperty({ type: String })
  operatedBy!: string;

  @ApiProperty({ type: String })
  failureReason!: string;
}

export class CssdCssdSterilizationCycleListResponseDtoMetaDto {
  @ApiProperty({ type: Number })
  total!: number;

  @ApiProperty({ type: Number })
  page!: number;

  @ApiProperty({ type: Number })
  limit!: number;

  @ApiProperty({ type: Number })
  totalPages!: number;
}

export class CssdCssdSterilizationCycleListResponseDto {
  @ApiProperty({
    type: () => [CssdCssdSterilizationCycleListResponseDtoDataItemDto],
  })
  data!: CssdCssdSterilizationCycleListResponseDtoDataItemDto[];

  @ApiProperty({ type: () => CssdCssdSterilizationCycleListResponseDtoMetaDto })
  meta!: CssdCssdSterilizationCycleListResponseDtoMetaDto;
}

export class CssdCssdSterilizationCycleResponseDto {
  @ApiProperty({ type: String })
  id!: string;

  @ApiProperty({ type: String })
  instrumentId!: string;

  @ApiProperty({ enum: ['Steam', 'ETO', 'Chemical'] })
  method!: 'Steam' | 'ETO' | 'Chemical';

  @ApiProperty({ type: String })
  startedAt!: string;

  @ApiProperty({ type: String })
  completedAt!: string;

  @ApiProperty({ enum: ['InProgress', 'Completed', 'Failed'] })
  status!: 'InProgress' | 'Completed' | 'Failed';

  @ApiProperty({ type: String })
  sterileExpiryAt!: string;

  @ApiProperty({ type: String })
  operatedBy!: string;

  @ApiProperty({ type: String })
  failureReason!: string;
}
