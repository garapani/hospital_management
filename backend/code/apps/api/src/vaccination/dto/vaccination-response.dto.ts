import { ApiProperty } from '@nestjs/swagger';

export class VaccinationVaccinationListResultResponseDtoDataItemDto {
  @ApiProperty({ type: String })
  id!: string;

  @ApiProperty({ type: String })
  patientId!: string;

  @ApiProperty({ type: String })
  vaccine!: string;

  @ApiProperty({ type: Number })
  doseNumber!: number;

  @ApiProperty({ type: String })
  administeredDate!: string;

  @ApiProperty({ type: String, nullable: true })
  batchNumber!: string;

  @ApiProperty({ type: String })
  administeredBy!: string;

  @ApiProperty({ type: String, nullable: true })
  notes!: string;
}

export class VaccinationVaccinationListResultResponseDtoMetaDto {
  @ApiProperty({ type: Number })
  total!: number;

  @ApiProperty({ type: Number })
  page!: number;

  @ApiProperty({ type: Number })
  limit!: number;

  @ApiProperty({ type: Number })
  totalPages!: number;
}

export class VaccinationVaccinationListResultResponseDto {
  @ApiProperty({
    type: () => [VaccinationVaccinationListResultResponseDtoDataItemDto],
  })
  data!: VaccinationVaccinationListResultResponseDtoDataItemDto[];

  @ApiProperty({
    type: () => VaccinationVaccinationListResultResponseDtoMetaDto,
  })
  meta!: VaccinationVaccinationListResultResponseDtoMetaDto;
}

export class VaccinationVaccinationRecordResponseDto {
  @ApiProperty({ type: String })
  id!: string;

  @ApiProperty({ type: String })
  patientId!: string;

  @ApiProperty({ type: String })
  vaccine!: string;

  @ApiProperty({ type: Number })
  doseNumber!: number;

  @ApiProperty({ type: String })
  administeredDate!: string;

  @ApiProperty({ type: String, nullable: true })
  batchNumber!: string;

  @ApiProperty({ type: String })
  administeredBy!: string;

  @ApiProperty({ type: String, nullable: true })
  notes!: string;
}
