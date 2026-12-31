import {
  IsEmail,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class CreateAccountDto {
  @ApiProperty({ type: String })
  @IsString()
  @MaxLength(255)
  username!: string;

  @ApiProperty({ type: String })
  @IsEmail()
  @MaxLength(255)
  email!: string;

  @ApiProperty({ type: String })
  @IsString()
  @MaxLength(255)
  displayName!: string;

  // @IsNotEmpty (not just @IsString): createStaffAccount's `input.password ?? generatedPassword`
  // (accounts.service.ts:122-123) only falls back on null/undefined, not "" — an empty string
  // here would silently create the account with an empty password instead of a generated one.
  /** Optional initial password — the backend generates one (returned once) when omitted. */
  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(72) // bcrypt's byte limit — longer values silently truncate on verify (auth P3 rule)
  password?: string;

  @ApiProperty({ type: String })
  @IsString()
  roleName!: string;
}

export class ChangeOwnPasswordDto {
  @ApiProperty({ type: String })
  @IsString()
  @MaxLength(72)
  currentPassword!: string;

  @ApiProperty({ type: String })
  @IsString()
  @MaxLength(72)
  newPassword!: string;
}

export class ResetPasswordDto {
  // Same empty-string gap as CreateAccountDto.password — resetPassword's `password ??
  // generatedPassword` (accounts.service.ts:392-393) doesn't catch "".
  /** Optional temporary password; when omitted the backend generates one (returned once). */
  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(72)
  password?: string;
}
