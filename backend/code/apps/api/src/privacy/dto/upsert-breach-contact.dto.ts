import {
  IsEmail,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

/**
 * Full replacement of one named breach contact (PUT semantics). Name is required; at least one
 * of email/phone is required (validated in `BreachContactsService`, including for direct callers).
 */
export class UpsertBreachContactDto {
  @ApiProperty({ type: String, description: 'Full name of the named contact' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  name!: string;

  @ApiProperty({
    type: String,
    required: false,
    nullable: true,
    description:
      'Contact email; at least one of email or phone must be supplied',
  })
  @IsOptional()
  @IsEmail()
  @MaxLength(254)
  email?: string | null;

  @ApiProperty({
    type: String,
    required: false,
    nullable: true,
    maxLength: 40,
    description:
      'Contact phone (digits, spaces, +, -, (, ), .); at least one of email or phone must be supplied',
  })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  phone?: string | null;
}
