import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsIn,
  ValidateNested,
} from 'class-validator';
import { PATIENT_CONSENT_TYPES } from '../entities/patient-consent.entity.js';
import type { PatientConsentType } from '../entities/patient-consent.entity.js';

export class PatientConsentDecisionDto {
  @IsIn([...PATIENT_CONSENT_TYPES])
  consentType!: PatientConsentType;

  @IsBoolean()
  granted!: boolean;
}

export class UpdatePatientConsentsDto {
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => PatientConsentDecisionDto)
  consents!: PatientConsentDecisionDto[];
}
