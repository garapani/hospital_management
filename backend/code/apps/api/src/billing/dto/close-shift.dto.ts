import { IsObject, IsOptional, IsString } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import type {
  DenominationCounts,
  ModeDeclaredTotals,
} from '../entities/cashier-shift.entity.js';

export class CloseShiftDto {
  /** e.g. `{ "500": 10, "200": 5, "100": 3 }` — validated against the known denomination set and
   *  non-negative-integer counts in CashierShiftService.closeShift, not here. */
  @ApiProperty({ type: 'object', additionalProperties: { type: Number } })
  @IsObject()
  cashDenominationCounts!: DenominationCounts;

  /** e.g. `{ "Card": 5000, "UPI": 8400 }` */
  @ApiProperty({
    type: 'object',
    additionalProperties: { type: Number },
    required: false,
  })
  @IsOptional()
  @IsObject()
  modeDeclaredTotals?: ModeDeclaredTotals;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  notes?: string;
}
