import { IsDateString, IsOptional, IsString } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class CheckDuplicatesDto {
  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  phoneNumber?: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  firstName?: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  lastName?: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsDateString()
  dateOfBirth?: string;
}
