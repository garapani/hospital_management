import { IsNumber, IsUUID } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class CreatePharmacyDispensingDto {
  // uuid columns — the §107 write-path-uuid rule.
  @ApiProperty({ type: String })
  @IsUUID()
  orderItemId!: string;

  // uuid column as well.
  @ApiProperty({ type: String })
  @IsUUID()
  inventoryItemId!: string;

  @ApiProperty({ type: Number })
  @IsNumber()
  quantity!: number;
}
