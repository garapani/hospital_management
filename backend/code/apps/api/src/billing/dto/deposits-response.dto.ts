import { ApiProperty } from '@nestjs/swagger';

export class DepositsDepositResponseDto {
  @ApiProperty({ type: String })
  id!: string;

  @ApiProperty({ type: String })
  patientId!: string;

  @ApiProperty({ type: Number })
  amount!: number;

  @ApiProperty({ type: Number })
  balance!: number;

  @ApiProperty({ type: String })
  receivedBy!: string;

  @ApiProperty({ type: String })
  receivedAt!: string;

  @ApiProperty({ type: String, nullable: true })
  notes!: string;

  @ApiProperty({ type: String, nullable: true })
  refundedBy!: string;

  @ApiProperty({ type: String, nullable: true })
  refundedAt!: string;
}

export class DepositsDepositListResultResponseDtoDataItemDto {
  @ApiProperty({ type: String })
  id!: string;

  @ApiProperty({ type: String })
  patientId!: string;

  @ApiProperty({ type: Number })
  amount!: number;

  @ApiProperty({ type: Number })
  balance!: number;

  @ApiProperty({ type: String })
  receivedBy!: string;

  @ApiProperty({ type: String })
  receivedAt!: string;

  @ApiProperty({ type: String, nullable: true })
  notes!: string;

  @ApiProperty({ type: String, nullable: true })
  refundedBy!: string;

  @ApiProperty({ type: String, nullable: true })
  refundedAt!: string;
}

export class DepositsDepositListResultResponseDtoMetaDto {
  @ApiProperty({ type: Number })
  total!: number;

  @ApiProperty({ type: Number })
  page!: number;

  @ApiProperty({ type: Number })
  limit!: number;

  @ApiProperty({ type: Number })
  totalPages!: number;
}

export class DepositsDepositListResultResponseDto {
  @ApiProperty({
    type: () => [DepositsDepositListResultResponseDtoDataItemDto],
  })
  data!: DepositsDepositListResultResponseDtoDataItemDto[];

  @ApiProperty({ type: () => DepositsDepositListResultResponseDtoMetaDto })
  meta!: DepositsDepositListResultResponseDtoMetaDto;
}
