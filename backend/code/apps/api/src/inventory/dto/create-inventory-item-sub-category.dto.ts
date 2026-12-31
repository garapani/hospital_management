import { IsBoolean, IsOptional, IsString, IsUUID } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class CreateInventoryItemSubCategoryDto {
  @ApiProperty({ type: String })
  @IsUUID()
  categoryId!: string;

  @ApiProperty({ type: String })
  @IsString()
  name!: string;

  @ApiProperty({ type: Boolean, required: false })
  @IsOptional()
  @IsBoolean()
  isConsumable?: boolean;
}
