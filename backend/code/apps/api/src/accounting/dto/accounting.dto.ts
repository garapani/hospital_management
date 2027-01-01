import { Type } from 'class-transformer';
import {
  IsArray,
  IsDateString,
  IsIn,
  IsISO8601,
  IsNumber,
  IsOptional,
  IsString,
  Min,
  ValidateNested,
  IsUUID,
} from 'class-validator';
import { PaginationQueryDto } from '@hospital/pagination';
import { ApiProperty } from '@nestjs/swagger';
import type { AccountType } from '../entities/ledger-account.entity.js';

export class CreateLedgerAccountDto {
  @ApiProperty({ type: String })
  @IsString()
  accountCode!: string;

  @ApiProperty({ type: String })
  @IsString()
  name!: string;

  @ApiProperty({ enum: ['Asset', 'Liability', 'Equity', 'Income', 'Expense'] })
  @IsIn(['Asset', 'Liability', 'Equity', 'Income', 'Expense'])
  type!: AccountType;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  parentAccountId?: string;
}

export class UpdateLedgerAccountDto {
  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  name?: string;

  @ApiProperty({
    enum: ['Asset', 'Liability', 'Equity', 'Income', 'Expense'],
    required: false,
  })
  @IsOptional()
  @IsIn(['Asset', 'Liability', 'Equity', 'Income', 'Expense'])
  type?: AccountType;

  @ApiProperty({ type: String, nullable: true, required: false })
  @IsOptional()
  @IsString()
  parentAccountId?: string | null;
}

export class JournalLineDto {
  // uuid column — the §107 write-path-uuid rule (a bad accountId would otherwise 500 on the
  // ledger FK/WHERE instead of a clean 400).
  @ApiProperty({ type: String })
  @IsUUID()
  accountId!: string;

  @ApiProperty({ type: Number, required: false })
  @IsOptional()
  @IsNumber()
  @Min(0)
  debit?: number;

  @ApiProperty({ type: Number, required: false })
  @IsOptional()
  @IsNumber()
  @Min(0)
  credit?: number;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  lineNarration?: string;
}

export class CreateJournalDto {
  @ApiProperty({ type: String })
  @IsDateString()
  entryDate!: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  narration?: string;

  @ApiProperty({ type: () => [JournalLineDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => JournalLineDto)
  lines!: JournalLineDto[];
}

export class ListJournalsQueryDto extends PaginationQueryDto {
  @ApiProperty({ enum: ['Draft', 'Posted'], required: false })
  @IsOptional()
  @IsIn(['Draft', 'Posted'])
  status?: 'Draft' | 'Posted';

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  from?: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsString()
  to?: string;
}

export class AccountingDateRangeQueryDto {
  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsISO8601()
  from?: string;

  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsISO8601()
  to?: string;
}

export class AsOfQueryDto {
  @ApiProperty({ type: String, required: false })
  @IsOptional()
  @IsISO8601()
  asOf?: string;
}
