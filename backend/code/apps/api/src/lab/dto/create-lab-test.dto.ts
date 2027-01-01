import { IsNumber, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class CreateLabTestDto {
  // uuid column — the §107 write-path-uuid rule.
  @ApiProperty({ type: String })
  @IsUUID()
  categoryId!: string;

  @ApiProperty({ type: String })
  @IsString()
  name!: string;

  @ApiProperty({ type: String })
  @IsString()
  code!: string;

  @ApiProperty({ type: String })
  @IsString()
  specimenType!: string;

  @ApiProperty({ type: Number, required: false })
  @IsOptional()
  @IsNumber()
  price?: number;

  @ApiProperty({
    type: String,
    required: false,
    nullable: true,
    maxLength: 20,
    description: 'HSN/SAC code used to resolve the GST rate at charge-capture (trimmed/uppercased).',
  })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  hsnSacCode?: string | null;
}
