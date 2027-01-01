import { Type } from 'class-transformer';
import {
  IsArray,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class CreateInvoiceItemDto {
  @ApiProperty({ type: String })
  @IsString()
  description!: string;

  @ApiProperty({ type: String, required: false, maxLength: 20 })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  hsnSacCode?: string;

  @ApiProperty({ type: Number, required: false })
  @IsOptional()
  @IsNumber()
  quantity?: number;

  // Money surface: a negative unit price would flow straight into the invoice total and the
  // revenue journal — rejected at the pipe (the discounts/tax fields already carry @Min(0)).
  @ApiProperty({ type: Number })
  @IsNumber()
  @Min(0)
  unitPrice!: number;

  @ApiProperty({ type: Number, required: false })
  @IsOptional()
  @IsNumber()
  @Min(0)
  discountAmount?: number;

  @ApiProperty({ type: Number, required: false })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  taxPercent?: number;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsUUID()
  sourceOrderItemId?: string;
}

export class CreateInvoiceDto {
  // uuid columns — a malformed id 500s on the FK/WHERE before the service's 404 can run
  // (the §107 write-path-uuid rule).
  @ApiProperty({ type: String })
  @IsUUID()
  patientId!: string;

  /** Deprecated — ignored when a tenant context with an accountId is active. */
  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  createdBy?: string;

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

  @ApiProperty({ type: () => [CreateInvoiceItemDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreateInvoiceItemDto)
  items!: CreateInvoiceItemDto[];
}
