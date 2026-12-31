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
  ValidateNested, IsUUID} from 'class-validator';
import { PaginationQueryDto } from '@hospital/pagination';
import type { AccountType } from '../entities/ledger-account.entity.js';

export class CreateAccountDto {
  @IsString()
  accountCode!: string;

  @IsString()
  name!: string;

  @IsIn(['Asset', 'Liability', 'Equity', 'Income', 'Expense'])
  type!: AccountType;

  @IsOptional()
  @IsString()
  parentAccountId?: string;
}

export class UpdateAccountDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsIn(['Asset', 'Liability', 'Equity', 'Income', 'Expense'])
  type?: AccountType;

  @IsOptional()
  @IsString()
  parentAccountId?: string | null;
}

export class JournalLineDto {
  // uuid column — the §107 write-path-uuid rule (a bad accountId would otherwise 500 on the
  // ledger FK/WHERE instead of a clean 400).
  @IsUUID()
  accountId!: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  debit?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  credit?: number;

  @IsOptional()
  @IsString()
  lineNarration?: string;
}

export class CreateJournalDto {
  @IsDateString()
  entryDate!: string;

  @IsOptional()
  @IsString()
  narration?: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => JournalLineDto)
  lines!: JournalLineDto[];
}

export class ListJournalsQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsIn(['Draft', 'Posted'])
  status?: 'Draft' | 'Posted';

  @IsOptional()
  @IsString()
  from?: string;

  @IsOptional()
  @IsString()
  to?: string;
}

export class DateRangeQueryDto {
  @IsOptional()
  @IsISO8601()
  from?: string;

  @IsOptional()
  @IsISO8601()
  to?: string;
}

export class AsOfQueryDto {
  @IsOptional()
  @IsISO8601()
  asOf?: string;
}
