import { ApiProperty } from '@nestjs/swagger';

export class AccountingLedgerAccountResponseDto {
  @ApiProperty({ type: String })
  id!: string;

  @ApiProperty({ type: String })
  accountCode!: string;

  @ApiProperty({ type: String })
  name!: string;

  @ApiProperty({ enum: ['Asset', 'Liability', 'Equity', 'Income', 'Expense'] })
  type!: 'Asset' | 'Liability' | 'Equity' | 'Income' | 'Expense';

  @ApiProperty({ type: String, nullable: true })
  parentAccountId!: string;

  @ApiProperty({ type: Boolean })
  isActive!: boolean;
}

export class AccountingJournalListResultResponseDtoDataItemDto {
  @ApiProperty({ type: String })
  id!: string;

  @ApiProperty({ type: String })
  journalNumber!: string;

  @ApiProperty({ type: String })
  entryDate!: string;

  @ApiProperty({ type: String, nullable: true })
  narration!: string;

  @ApiProperty({ enum: ['Draft', 'Posted'] })
  status!: 'Draft' | 'Posted';

  @ApiProperty({ type: String, nullable: true })
  postedBy!: string;

  @ApiProperty({ type: String, nullable: true })
  postedAt!: string;

  @ApiProperty({ type: String })
  updatedAt!: string;
}

export class AccountingJournalListResultResponseDtoMetaDto {
  @ApiProperty({ type: Number })
  total!: number;

  @ApiProperty({ type: Number })
  page!: number;

  @ApiProperty({ type: Number })
  limit!: number;

  @ApiProperty({ type: Number })
  totalPages!: number;
}

export class AccountingJournalListResultResponseDto {
  @ApiProperty({
    type: () => [AccountingJournalListResultResponseDtoDataItemDto],
  })
  data!: AccountingJournalListResultResponseDtoDataItemDto[];

  @ApiProperty({ type: () => AccountingJournalListResultResponseDtoMetaDto })
  meta!: AccountingJournalListResultResponseDtoMetaDto;
}

export class AccountingJournalWithLinesResponseDtoLinesItemDto {
  @ApiProperty({ type: String })
  id!: string;

  @ApiProperty({ type: String })
  journalId!: string;

  @ApiProperty({ type: String })
  accountId!: string;

  @ApiProperty({ type: Number })
  debit!: number;

  @ApiProperty({ type: Number })
  credit!: number;

  @ApiProperty({ type: String, nullable: true })
  lineNarration!: string;
}

export class AccountingJournalWithLinesResponseDto {
  @ApiProperty({
    type: () => [AccountingJournalWithLinesResponseDtoLinesItemDto],
  })
  lines!: AccountingJournalWithLinesResponseDtoLinesItemDto[];

  @ApiProperty({ type: String })
  id!: string;

  @ApiProperty({ type: String })
  journalNumber!: string;

  @ApiProperty({ type: String })
  entryDate!: string;

  @ApiProperty({ type: String, nullable: true })
  narration!: string;

  @ApiProperty({ enum: ['Draft', 'Posted'] })
  status!: 'Draft' | 'Posted';

  @ApiProperty({ type: String, nullable: true })
  postedBy!: string;

  @ApiProperty({ type: String, nullable: true })
  postedAt!: string;

  @ApiProperty({ type: String })
  updatedAt!: string;
}

export class AccountingJournalEntryResponseDto {
  @ApiProperty({ type: String })
  id!: string;

  @ApiProperty({ type: String })
  journalNumber!: string;

  @ApiProperty({ type: String })
  entryDate!: string;

  @ApiProperty({ type: String, nullable: true })
  narration!: string;

  @ApiProperty({ enum: ['Draft', 'Posted'] })
  status!: 'Draft' | 'Posted';

  @ApiProperty({ type: String, nullable: true })
  postedBy!: string;

  @ApiProperty({ type: String, nullable: true })
  postedAt!: string;

  @ApiProperty({ type: String })
  updatedAt!: string;
}

export class AccountingTrialBalanceRowResponseDto {
  @ApiProperty({ type: String })
  accountId!: string;

  @ApiProperty({ type: String })
  accountCode!: string;

  @ApiProperty({ type: String })
  accountName!: string;

  @ApiProperty({ enum: ['Asset', 'Liability', 'Equity', 'Income', 'Expense'] })
  accountType!: 'Asset' | 'Liability' | 'Equity' | 'Income' | 'Expense';

  @ApiProperty({ type: Number })
  debitTotal!: number;

  @ApiProperty({ type: Number })
  creditTotal!: number;

  @ApiProperty({ type: Number })
  balance!: number;
}

export class AccountingIncomeStatementResponseDtoIncomeItemDto {
  @ApiProperty({ type: String })
  accountCode!: string;

  @ApiProperty({ type: String })
  accountName!: string;

  @ApiProperty({ type: Number })
  amount!: number;
}

export class AccountingIncomeStatementResponseDtoExpensesItemDto {
  @ApiProperty({ type: String })
  accountCode!: string;

  @ApiProperty({ type: String })
  accountName!: string;

  @ApiProperty({ type: Number })
  amount!: number;
}

export class AccountingIncomeStatementResponseDto {
  @ApiProperty({
    type: () => [AccountingIncomeStatementResponseDtoIncomeItemDto],
  })
  income!: AccountingIncomeStatementResponseDtoIncomeItemDto[];

  @ApiProperty({
    type: () => [AccountingIncomeStatementResponseDtoExpensesItemDto],
  })
  expenses!: AccountingIncomeStatementResponseDtoExpensesItemDto[];

  @ApiProperty({ type: Number })
  netIncome!: number;
}

export class AccountingBalanceSheetResponseDtoAssetsItemDto {
  @ApiProperty({ type: String })
  accountCode!: string;

  @ApiProperty({ type: String })
  accountName!: string;

  @ApiProperty({ enum: ['Asset', 'Liability', 'Equity', 'Income', 'Expense'] })
  accountType!: 'Asset' | 'Liability' | 'Equity' | 'Income' | 'Expense';

  @ApiProperty({ type: Number })
  amount!: number;
}

export class AccountingBalanceSheetResponseDtoLiabilitiesAndEquityItemDto {
  @ApiProperty({ type: String })
  accountCode!: string;

  @ApiProperty({ type: String })
  accountName!: string;

  @ApiProperty({ enum: ['Asset', 'Liability', 'Equity', 'Income', 'Expense'] })
  accountType!: 'Asset' | 'Liability' | 'Equity' | 'Income' | 'Expense';

  @ApiProperty({ type: Number })
  amount!: number;
}

export class AccountingBalanceSheetResponseDto {
  @ApiProperty({ type: () => [AccountingBalanceSheetResponseDtoAssetsItemDto] })
  assets!: AccountingBalanceSheetResponseDtoAssetsItemDto[];

  @ApiProperty({
    type: () => [AccountingBalanceSheetResponseDtoLiabilitiesAndEquityItemDto],
  })
  liabilitiesAndEquity!: AccountingBalanceSheetResponseDtoLiabilitiesAndEquityItemDto[];

  @ApiProperty({ type: Number })
  totalAssets!: number;

  @ApiProperty({ type: Number })
  totalLiabilitiesAndEquity!: number;
}
