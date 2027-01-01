import { ApiProperty } from '@nestjs/swagger';

export class MaternityMaternityListResultResponseDtoDataItemDto {
  @ApiProperty({ type: String })
  id!: string;

  @ApiProperty({ type: String })
  admissionId!: string;

  @ApiProperty({ type: String })
  patientId!: string;

  @ApiProperty({ type: Number })
  gravida!: number;

  @ApiProperty({ type: Number })
  para!: number;

  @ApiProperty({ type: String, nullable: true })
  lmp!: string;

  @ApiProperty({ type: String, nullable: true })
  edd!: string;

  @ApiProperty({ type: String, nullable: true })
  deliveryDate!: string;

  @ApiProperty({
    enum: ['Normal', 'C-Section', 'Instrumental'],
    nullable: true,
  })
  deliveryType!: 'Normal' | 'C-Section' | 'Instrumental';

  @ApiProperty({ type: Number })
  babyCount!: number;

  @ApiProperty({ type: String, nullable: true })
  complications!: string;

  @ApiProperty({ type: String, nullable: true })
  deliveredBy!: string;

  @ApiProperty({ type: String, nullable: true })
  notes!: string;
}

export class MaternityMaternityListResultResponseDtoMetaDto {
  @ApiProperty({ type: Number })
  total!: number;

  @ApiProperty({ type: Number })
  page!: number;

  @ApiProperty({ type: Number })
  limit!: number;

  @ApiProperty({ type: Number })
  totalPages!: number;
}

export class MaternityMaternityListResultResponseDto {
  @ApiProperty({
    type: () => [MaternityMaternityListResultResponseDtoDataItemDto],
  })
  data!: MaternityMaternityListResultResponseDtoDataItemDto[];

  @ApiProperty({ type: () => MaternityMaternityListResultResponseDtoMetaDto })
  meta!: MaternityMaternityListResultResponseDtoMetaDto;
}

export class MaternityMaternityRecordResponseDto {
  @ApiProperty({ type: String })
  id!: string;

  @ApiProperty({ type: String })
  admissionId!: string;

  @ApiProperty({ type: String })
  patientId!: string;

  @ApiProperty({ type: Number })
  gravida!: number;

  @ApiProperty({ type: Number })
  para!: number;

  @ApiProperty({ type: String, nullable: true })
  lmp!: string;

  @ApiProperty({ type: String, nullable: true })
  edd!: string;

  @ApiProperty({ type: String, nullable: true })
  deliveryDate!: string;

  @ApiProperty({
    enum: ['Normal', 'C-Section', 'Instrumental'],
    nullable: true,
  })
  deliveryType!: 'Normal' | 'C-Section' | 'Instrumental';

  @ApiProperty({ type: Number })
  babyCount!: number;

  @ApiProperty({ type: String, nullable: true })
  complications!: string;

  @ApiProperty({ type: String, nullable: true })
  deliveredBy!: string;

  @ApiProperty({ type: String, nullable: true })
  notes!: string;
}
