import { IsOptional, IsString } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class CreateInventoryVendorDto {
  @ApiProperty({ type: String })
  @IsString()
  name!: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  contactPerson?: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  phone?: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  address?: string;
}
