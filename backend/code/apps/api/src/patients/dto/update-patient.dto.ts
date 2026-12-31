import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsDateString,
  IsEmail,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  ValidateNested,
} from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import {
  CreatePatientAddressDto,
  CreatePatientKinDto,
} from './create-patient.dto.js';

export class UpdatePatientDto {
  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  firstName?: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  middleName?: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  lastName?: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  @IsIn(['Male', 'Female', 'Other', 'Unknown'])
  gender?: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsDateString()
  dateOfBirth?: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  age?: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @Matches(/^[0-9]{10}$/, { message: 'phoneNumber must be a 10-digit number' })
  phoneNumber?: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsEmail()
  email?: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsIn(['A+', 'A-', 'B+', 'B-', 'O+', 'O-', 'AB+', 'AB-', 'Unknown'])
  bloodGroup?: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  allergies?: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  governmentIdType?: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  governmentIdNumber?: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  insuranceProvider?: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  insurancePolicyNumber?: string;

  @ApiProperty({ type: () => [CreatePatientAddressDto], required: false })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreatePatientAddressDto)
  addresses?: CreatePatientAddressDto[];

  @ApiProperty({ type: () => [CreatePatientKinDto], required: false })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreatePatientKinDto)
  kins?: CreatePatientKinDto[];

  @ApiProperty({ type: Boolean, required: false })
  @IsOptional()
  @IsBoolean()
  allowDuplicate?: boolean;
}
