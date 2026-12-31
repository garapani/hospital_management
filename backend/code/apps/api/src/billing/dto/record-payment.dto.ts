import { IsNumber, IsOptional, IsString } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class RecordPaymentDto {
  @ApiProperty({ type: Number })
  @IsNumber()
  amount!: number;

  @ApiProperty({ type: String })
  @IsString()
  paymentMode!: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  sourceDepositId?: string;

  /** UPI ref number / cheque number / card auth code — whichever `paymentMode` implies. */
  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  transactionReference?: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  bankName?: string;

  /** Deprecated — ignored when a tenant context with an accountId is active. */
  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  receivedBy?: string;
}
