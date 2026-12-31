import { IsOptional, IsString } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class CreateBedDto {
  @ApiProperty({ type: String })
  @IsString()
  bedNumber!: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  bedType?: string;
}
