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
import { PatientConsentDecisionDto } from './patient-consent.dto.js';

export class CreatePatientAddressDto {
  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  addressType?: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  streetAddress?: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  city?: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  state?: string;

  // 2-digit GST state code, e.g. '27' — used for GST place-of-supply (CGST+SGST vs IGST)
  // determination, distinct from the free-text `state` above.
  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  @Matches(/^\d{2}$/, { message: 'stateCode must be a 2-digit GST state code' })
  stateCode?: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  postalCode?: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  country?: string;
}

export class CreatePatientKinDto {
  @ApiProperty({ type: String })
  @IsString()
  kinName!: string;

  @ApiProperty({ type: String })
  @IsString()
  relationship!: string;

  @ApiProperty({ type: String })
  @IsString()
  phoneNumber!: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  email?: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  address?: string;
}

export class CreatePatientDto {
  @ApiProperty({ type: String })
  @IsString()
  @IsNotEmpty()
  firstName!: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  middleName?: string;

  @ApiProperty({ type: String })
  @IsString()
  @IsNotEmpty()
  lastName!: string;

  @ApiProperty({ type: String })
  @IsString()
  @IsIn(['Male', 'Female', 'Other', 'Unknown'])
  gender!: string;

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

  /** Optional at the DTO level so existing API consumers keep working; the registration UI sends
   *  all three purposes, including explicit false decisions for anything the patient declined. */
  @ApiProperty({ type: () => [PatientConsentDecisionDto], required: false })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => PatientConsentDecisionDto)
  consents?: PatientConsentDecisionDto[];
}
