import { IsEmail, IsNotEmpty, IsOptional, IsString } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class CreatePortalInviteDto {
  @ApiProperty({ type: String })
  @IsString()
  @IsNotEmpty()
  username!: string;

  /** Falls back to the patient record's own email when omitted. */
  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsEmail()
  email?: string;
}
