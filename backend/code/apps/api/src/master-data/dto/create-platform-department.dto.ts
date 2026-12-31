import { IsBoolean, IsString, ValidateIf } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class CreatePlatformDepartmentDto {
  @ApiProperty({ type: String })
  @IsString()
  departmentCode!: string;

  @ApiProperty({ type: String })
  @IsString()
  departmentName!: string;

  @ApiProperty({ type: String, nullable: true })
  @ValidateIf((_object, value) => value !== null)
  @IsString()
  description!: string | null;

  @ApiProperty({ type: Boolean })
  @IsBoolean()
  isAppointmentApplicable!: boolean;
}
