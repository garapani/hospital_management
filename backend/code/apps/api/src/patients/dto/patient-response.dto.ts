import { ApiProperty } from '@nestjs/swagger';

/**
 * Response metadata for the patients slice. The controller returns TypeORM entities directly, so
 * these DTOs intentionally mirror the fields the staff console consumes (and the entity's
 * serialized columns) rather than adding a runtime serialization layer. They exist so the OpenAPI
 * document carries response schemas that the frontend field-level contract can be checked against.
 */
export class PatientAddressResponseDto {
  @ApiProperty({ type: String, required: false })
  addressType?: string;

  @ApiProperty({ type: String, required: false })
  streetAddress?: string;

  @ApiProperty({ type: String, required: false })
  city?: string;

  @ApiProperty({ type: String, required: false })
  state?: string;

  @ApiProperty({ type: String, required: false })
  postalCode?: string;

  @ApiProperty({ type: String, required: false })
  country?: string;
}

export class PatientKinResponseDto {
  @ApiProperty({ type: String })
  kinName!: string;

  @ApiProperty({ type: String })
  relationship!: string;

  @ApiProperty({ type: String })
  phoneNumber!: string;

  @ApiProperty({ type: String, required: false })
  email?: string;

  @ApiProperty({ type: String, required: false })
  address?: string;
}

export class PatientResponseDto {
  @ApiProperty({ type: String })
  id!: string;

  @ApiProperty({ type: String })
  patientNo!: string;

  @ApiProperty({ type: String })
  firstName!: string;

  @ApiProperty({ type: String, required: false, nullable: true })
  middleName?: string | null;

  @ApiProperty({ type: String })
  lastName!: string;

  @ApiProperty({ type: String })
  gender!: string;

  @ApiProperty({ type: String, required: false, nullable: true })
  dateOfBirth?: string | null;

  @ApiProperty({ type: String, required: false, nullable: true })
  age?: string | null;

  @ApiProperty({ type: String, required: false, nullable: true })
  phoneNumber?: string | null;

  @ApiProperty({ type: String, required: false, nullable: true })
  email?: string | null;

  @ApiProperty({ type: String, required: false, nullable: true })
  bloodGroup?: string | null;

  @ApiProperty({ type: String, required: false, nullable: true })
  allergies?: string | null;

  @ApiProperty({ type: String, required: false, nullable: true })
  governmentIdType?: string | null;

  @ApiProperty({ type: String, required: false, nullable: true })
  governmentIdNumber?: string | null;

  @ApiProperty({ type: String, required: false, nullable: true })
  insuranceProvider?: string | null;

  @ApiProperty({ type: String, required: false, nullable: true })
  insurancePolicyNumber?: string | null;

  @ApiProperty({ type: Boolean })
  isActive!: boolean;

  @ApiProperty({ type: String })
  createdAt!: string;

  @ApiProperty({ type: String })
  updatedAt!: string;

  @ApiProperty({ type: () => [PatientAddressResponseDto], required: false })
  addresses?: PatientAddressResponseDto[];

  @ApiProperty({ type: () => [PatientKinResponseDto], required: false })
  kins?: PatientKinResponseDto[];
}

export class PaginationMetaDto {
  @ApiProperty({ type: Number })
  total!: number;

  @ApiProperty({ type: Number })
  page!: number;

  @ApiProperty({ type: Number })
  limit!: number;

  @ApiProperty({ type: Number })
  totalPages!: number;
}

export class PatientListResponseDto {
  @ApiProperty({ type: () => [PatientResponseDto] })
  data!: PatientResponseDto[];

  @ApiProperty({ type: PaginationMetaDto })
  meta!: PaginationMetaDto;
}

export class PatientConsentResponseDto {
  @ApiProperty({ type: String })
  id!: string;

  @ApiProperty({ type: String })
  patientId!: string;

  @ApiProperty({
    enum: ['Registration', 'Treatment', 'Marketing', 'DataSharing'],
  })
  consentType!: string;

  @ApiProperty({ type: Boolean })
  granted!: boolean;

  @ApiProperty({ type: String, nullable: true })
  grantedAt!: string | null;

  @ApiProperty({ type: String, nullable: true })
  withdrawnAt!: string | null;

  @ApiProperty({
    type: String,
    nullable: true,
    description:
      'Version of the consent notice shown for the latest decision; null for pre-versioning rows',
  })
  noticeVersion!: string | null;

  @ApiProperty({
    type: String,
    nullable: true,
    description:
      'SHA-256 (hex) of the notice text, the safe snapshot reference for that version',
  })
  noticeContentHash!: string | null;

  @ApiProperty({ type: String, required: false })
  createdAt?: string;

  @ApiProperty({ type: String, required: false })
  updatedAt?: string;
}

export class PortalInviteResultDto {
  @ApiProperty({ type: String })
  id!: string;

  @ApiProperty({ enum: ['patient'] })
  accountType!: string;

  @ApiProperty({ type: String, nullable: true })
  username!: string | null;

  @ApiProperty({ type: String, nullable: true })
  email!: string | null;

  @ApiProperty({ type: String })
  displayName!: string;

  @ApiProperty({ type: Boolean })
  isActive!: boolean;

  @ApiProperty({ type: Boolean })
  needsPasswordUpdate!: boolean;

  @ApiProperty({ type: String, nullable: true })
  patientId!: string | null;

  @ApiProperty({ type: String })
  initialPassword!: string;
}
