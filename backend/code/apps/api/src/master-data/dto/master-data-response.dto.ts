import { ApiProperty } from '@nestjs/swagger';

export class MasterDataDepartmentListResponseDtoDataItemDto {
  @ApiProperty({ type: String })
  id!: string;

  @ApiProperty({ type: String })
  departmentCode!: string;

  @ApiProperty({ type: String })
  departmentName!: string;

  @ApiProperty({ type: String, nullable: true })
  description!: string;

  @ApiProperty({ type: Boolean })
  isAppointmentApplicable!: boolean;

  @ApiProperty({ type: String, nullable: true })
  parentDepartmentId!: string;

  @ApiProperty({ type: String, nullable: true })
  roomNumber!: string;

  @ApiProperty({ type: String, nullable: true })
  noticeText!: string;

  @ApiProperty({ type: Boolean })
  isActive!: boolean;

  @ApiProperty({ type: String })
  createdAt!: string;

  @ApiProperty({ type: String })
  updatedAt!: string;
}

export class MasterDataDepartmentListResponseDtoMetaDto {
  @ApiProperty({ type: Number })
  total!: number;

  @ApiProperty({ type: Number })
  page!: number;

  @ApiProperty({ type: Number })
  limit!: number;

  @ApiProperty({ type: Number })
  totalPages!: number;
}

export class MasterDataDepartmentListResponseDto {
  @ApiProperty({ type: () => [MasterDataDepartmentListResponseDtoDataItemDto] })
  data!: MasterDataDepartmentListResponseDtoDataItemDto[];

  @ApiProperty({ type: () => MasterDataDepartmentListResponseDtoMetaDto })
  meta!: MasterDataDepartmentListResponseDtoMetaDto;
}

export class MasterDataDepartmentResponseDto {
  @ApiProperty({ type: String })
  id!: string;

  @ApiProperty({ type: String })
  departmentCode!: string;

  @ApiProperty({ type: String })
  departmentName!: string;

  @ApiProperty({ type: String, nullable: true })
  description!: string;

  @ApiProperty({ type: Boolean })
  isAppointmentApplicable!: boolean;

  @ApiProperty({ type: String, nullable: true })
  parentDepartmentId!: string;

  @ApiProperty({ type: String, nullable: true })
  roomNumber!: string;

  @ApiProperty({ type: String, nullable: true })
  noticeText!: string;

  @ApiProperty({ type: Boolean })
  isActive!: boolean;

  @ApiProperty({ type: String })
  createdAt!: string;

  @ApiProperty({ type: String })
  updatedAt!: string;
}

export class MasterDataWardListResponseDtoDataItemDto {
  @ApiProperty({ type: String })
  id!: string;

  @ApiProperty({ type: String })
  wardCode!: string;

  @ApiProperty({ type: String })
  wardName!: string;

  @ApiProperty({ type: String })
  wardType!: string;

  @ApiProperty({ type: Number })
  bedCapacity!: number;

  @ApiProperty({ type: Boolean })
  isActive!: boolean;

  @ApiProperty({ type: String })
  createdAt!: string;

  @ApiProperty({ type: String })
  updatedAt!: string;
}

export class MasterDataWardListResponseDtoMetaDto {
  @ApiProperty({ type: Number })
  total!: number;

  @ApiProperty({ type: Number })
  page!: number;

  @ApiProperty({ type: Number })
  limit!: number;

  @ApiProperty({ type: Number })
  totalPages!: number;
}

export class MasterDataWardListResponseDto {
  @ApiProperty({ type: () => [MasterDataWardListResponseDtoDataItemDto] })
  data!: MasterDataWardListResponseDtoDataItemDto[];

  @ApiProperty({ type: () => MasterDataWardListResponseDtoMetaDto })
  meta!: MasterDataWardListResponseDtoMetaDto;
}

export class MasterDataWardResponseDto {
  @ApiProperty({ type: String })
  id!: string;

  @ApiProperty({ type: String })
  wardCode!: string;

  @ApiProperty({ type: String })
  wardName!: string;

  @ApiProperty({ type: String })
  wardType!: string;

  @ApiProperty({ type: Number })
  bedCapacity!: number;

  @ApiProperty({ type: Boolean })
  isActive!: boolean;

  @ApiProperty({ type: String })
  createdAt!: string;

  @ApiProperty({ type: String })
  updatedAt!: string;
}

export class MasterDataBedListResponseDtoDataItemDto {
  @ApiProperty({ type: String })
  id!: string;

  @ApiProperty({ type: String })
  wardId!: string;

  @ApiProperty({ type: String })
  bedNumber!: string;

  @ApiProperty({ type: String, nullable: true })
  bedType!: string;

  @ApiProperty({ type: String })
  status!: string;

  @ApiProperty({ type: Boolean })
  isActive!: boolean;

  @ApiProperty({ type: String })
  createdAt!: string;
}

export class MasterDataBedListResponseDtoMetaDto {
  @ApiProperty({ type: Number })
  total!: number;

  @ApiProperty({ type: Number })
  page!: number;

  @ApiProperty({ type: Number })
  limit!: number;

  @ApiProperty({ type: Number })
  totalPages!: number;
}

export class MasterDataBedListResponseDto {
  @ApiProperty({ type: () => [MasterDataBedListResponseDtoDataItemDto] })
  data!: MasterDataBedListResponseDtoDataItemDto[];

  @ApiProperty({ type: () => MasterDataBedListResponseDtoMetaDto })
  meta!: MasterDataBedListResponseDtoMetaDto;
}

export class MasterDataBedResponseDto {
  @ApiProperty({ type: String })
  id!: string;

  @ApiProperty({ type: String })
  wardId!: string;

  @ApiProperty({ type: String })
  bedNumber!: string;

  @ApiProperty({ type: String, nullable: true })
  bedType!: string;

  @ApiProperty({ type: String })
  status!: string;

  @ApiProperty({ type: Boolean })
  isActive!: boolean;

  @ApiProperty({ type: String })
  createdAt!: string;
}
