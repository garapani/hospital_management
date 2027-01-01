import { ApiProperty } from '@nestjs/swagger';

export class EmployeeEmployeeListResponseDtoDataItemDto {
  @ApiProperty({ type: String })
  id!: string;

  @ApiProperty({ type: String })
  employeeCode!: string;

  @ApiProperty({ type: String })
  firstName!: string;

  @ApiProperty({ type: String })
  lastName!: string;

  @ApiProperty({ type: String, nullable: true })
  departmentId!: string;

  @ApiProperty({ type: String, nullable: true })
  designation!: string;

  @ApiProperty({ type: String, nullable: true })
  phone!: string;

  @ApiProperty({ type: String, nullable: true })
  email!: string;

  @ApiProperty({ type: String })
  joinDate!: string;

  @ApiProperty({ enum: ['FullTime', 'PartTime', 'Contract'] })
  employmentType!: 'FullTime' | 'PartTime' | 'Contract';

  @ApiProperty({ type: Number })
  monthlyBasicSalary!: number;

  @ApiProperty({ type: Boolean })
  isActive!: boolean;

  @ApiProperty({ type: String })
  createdAt!: string;

  @ApiProperty({ type: String })
  updatedAt!: string;
}

export class EmployeeEmployeeListResponseDtoMetaDto {
  @ApiProperty({ type: Number })
  total!: number;

  @ApiProperty({ type: Number })
  page!: number;

  @ApiProperty({ type: Number })
  limit!: number;

  @ApiProperty({ type: Number })
  totalPages!: number;
}

export class EmployeeEmployeeListResponseDto {
  @ApiProperty({ type: () => [EmployeeEmployeeListResponseDtoDataItemDto] })
  data!: EmployeeEmployeeListResponseDtoDataItemDto[];

  @ApiProperty({ type: () => EmployeeEmployeeListResponseDtoMetaDto })
  meta!: EmployeeEmployeeListResponseDtoMetaDto;
}

export class EmployeeEmployeeResponseDto {
  @ApiProperty({ type: String })
  id!: string;

  @ApiProperty({ type: String })
  employeeCode!: string;

  @ApiProperty({ type: String })
  firstName!: string;

  @ApiProperty({ type: String })
  lastName!: string;

  @ApiProperty({ type: String, nullable: true })
  departmentId!: string;

  @ApiProperty({ type: String, nullable: true })
  designation!: string;

  @ApiProperty({ type: String, nullable: true })
  phone!: string;

  @ApiProperty({ type: String, nullable: true })
  email!: string;

  @ApiProperty({ type: String })
  joinDate!: string;

  @ApiProperty({ enum: ['FullTime', 'PartTime', 'Contract'] })
  employmentType!: 'FullTime' | 'PartTime' | 'Contract';

  @ApiProperty({ type: Number })
  monthlyBasicSalary!: number;

  @ApiProperty({ type: Boolean })
  isActive!: boolean;

  @ApiProperty({ type: String })
  createdAt!: string;

  @ApiProperty({ type: String })
  updatedAt!: string;
}
