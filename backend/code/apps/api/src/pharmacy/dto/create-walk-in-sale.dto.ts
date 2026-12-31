import { IsNumber, IsOptional, IsPositive, IsString, IsUUID } from 'class-validator';

export class CreateWalkInSaleDto {
  // uuid column — the §107 write-path-uuid rule.
  @IsUUID()
  patientId!: string;

  // uuid column as well.
  @IsUUID()
  inventoryItemId!: string;

  @IsNumber()
  @IsPositive()
  quantity!: number;

  /** Deprecated — ignored when a tenant context with an accountId is active. */
  @IsOptional()
  @IsString()
  dispensedBy?: string;
}
