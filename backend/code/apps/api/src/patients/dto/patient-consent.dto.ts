import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsIn,
  ValidateNested,
} from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { PATIENT_CONSENT_TYPES } from '../entities/patient-consent.entity.js';
import type { PatientConsentType } from '../entities/patient-consent.entity.js';

export class PatientConsentDecisionDto {
  @ApiProperty({ enum: ['Registration', 'Treatment', 'Marketing'] })
  @IsIn([...PATIENT_CONSENT_TYPES])
  consentType!: PatientConsentType;

  @ApiProperty({ type: Boolean })
  @IsBoolean()
  granted!: boolean;
}

export class UpdatePatientConsentsDto {
  @ApiProperty({ type: () => [PatientConsentDecisionDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => PatientConsentDecisionDto)
  consents!: PatientConsentDecisionDto[];
}
