import { IsNumber, IsOptional, IsString } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class CreateWardDto {
  @ApiProperty({ type: String })
  @IsString()
  wardCode!: string;

  @ApiProperty({ type: String })
  @IsString()
  wardName!: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  wardType?: string;

  @ApiProperty({ type: Number, required: false })
  @IsOptional()
  @IsNumber()
  bedCapacity?: number;
}
