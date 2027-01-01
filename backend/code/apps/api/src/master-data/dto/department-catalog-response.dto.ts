import { ApiProperty } from '@nestjs/swagger';

export class DepartmentCatalogDepartmentCatalogResponseDto {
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

  @ApiProperty({ type: Boolean })
  isActive!: boolean;

  @ApiProperty({ type: String })
  createdAt!: string;
}
