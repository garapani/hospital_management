import { IsBoolean, IsOptional, IsString } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class UpdatePlatformDepartmentDto {
  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  departmentName?: string;

  @ApiProperty({ type: String, nullable: true, required: false })
  @IsOptional()
  @IsString()
  description?: string | null;

  @ApiProperty({ type: Boolean, required: false })
  @IsOptional()
  @IsBoolean()
  isAppointmentApplicable?: boolean;
}
