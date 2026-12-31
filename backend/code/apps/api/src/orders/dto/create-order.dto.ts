import { Type } from 'class-transformer';
import {
  IsArray,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  ValidateNested,
} from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

// The only itemType values any downstream workflow module (Lab/Radiology/Pharmacy) recognizes —
// anything else is accepted today, saved, and then silently orphaned (never requisitioned,
// dispensed, or billed).
export const ORDER_ITEM_TYPES = ['Lab', 'Radiology', 'Pharmacy'] as const;

export class CreateOrderItemDto {
  @ApiProperty({ type: String })
  @IsIn(ORDER_ITEM_TYPES)
  itemType!: string;

  @ApiProperty({ type: String })
  @IsString()
  itemDescription!: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  priority?: string;
}

export class CreateOrderDto {
  // uuid columns — a malformed id 500s on the uuid WHERE before the service's not-found path
  // (the §107 write-path-uuid rule; orders was another module the sweep missed).
  @ApiProperty({ type: String })
  @IsUUID()
  patientId!: string;

  /** Deprecated — ignored when a tenant context with an accountId is active. */
  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  orderedBy?: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsUUID()
  sourceAppointmentId?: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsUUID()
  sourceAdmissionId?: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  notes?: string;

  @ApiProperty({ type: () => [CreateOrderItemDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreateOrderItemDto)
  items!: CreateOrderItemDto[];
}
