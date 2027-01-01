import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { PermissionGuard } from '@hospital/auth-guards';
import { createApiValidationPipe } from '../app/api-validation-pipe.js';
import { AccountingController } from './accounting.controller.js';
import { AccountingService } from './accounting.service.js';
import { AccountingExportService } from './accounting-export.service.js';

describe('AccountingController query DTO validation', () => {
  let app: INestApplication;

  const accountingServiceMock = {
    trialBalance: jest.fn().mockResolvedValue([]),
    incomeStatement: jest
      .fn()
      .mockResolvedValue({ income: [], expenses: [], netIncome: 0 }),
    balanceSheet: jest.fn().mockResolvedValue({
      assets: [],
      liabilitiesAndEquity: [],
      totalAssets: 0,
      totalLiabilitiesAndEquity: 0,
    }),
  };

  const accountingExportServiceMock = {
    exportTrialBalanceCsv: jest.fn().mockResolvedValue('csv'),
    exportTrialBalancePdf: jest.fn().mockResolvedValue(Buffer.from('pdf')),
    exportTrialBalanceExcel: jest.fn().mockResolvedValue(Buffer.from('xlsx')),
    exportIncomeStatementCsv: jest.fn().mockResolvedValue('csv'),
    exportIncomeStatementPdf: jest.fn().mockResolvedValue(Buffer.from('pdf')),
    exportIncomeStatementExcel: jest
      .fn()
      .mockResolvedValue(Buffer.from('xlsx')),
    exportBalanceSheetCsv: jest.fn().mockResolvedValue('csv'),
    exportBalanceSheetPdf: jest.fn().mockResolvedValue(Buffer.from('pdf')),
    exportBalanceSheetExcel: jest.fn().mockResolvedValue(Buffer.from('xlsx')),
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [AccountingController],
      providers: [
        { provide: AccountingService, useValue: accountingServiceMock },
        {
          provide: AccountingExportService,
          useValue: accountingExportServiceMock,
        },
      ],
    })
      .overrideGuard(PermissionGuard)
      .useValue({ canActivate: () => true })
      .compile();

    app = moduleRef.createNestApplication();
    app.useGlobalPipes(createApiValidationPipe());
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  const dateRangeEndpoints = [
    '/accounting/reports/trial-balance',
    '/accounting/reports/income-statement',
    '/accounting/reports/trial-balance/export.csv',
    '/accounting/reports/trial-balance/export.pdf',
    '/accounting/reports/trial-balance/export.xlsx',
    '/accounting/reports/income-statement/export.csv',
    '/accounting/reports/income-statement/export.pdf',
    '/accounting/reports/income-statement/export.xlsx',
  ];

  const asOfEndpoints = [
    '/accounting/reports/balance-sheet',
    '/accounting/reports/balance-sheet/export.csv',
    '/accounting/reports/balance-sheet/export.pdf',
    '/accounting/reports/balance-sheet/export.xlsx',
  ];

  describe.each(dateRangeEndpoints)(
    'GET %s (AccountingDateRangeQueryDto)',
    (path) => {
      it('returns 400 when from or to is not a valid ISO 8601 date', async () => {
        const badFrom = await request(app.getHttpServer())
          .get(path)
          .query({ from: 'not-a-date' });
        expect(badFrom.status).toBe(400);

        const badTo = await request(app.getHttpServer())
          .get(path)
          .query({ to: '2026-99-99' });
        expect(badTo.status).toBe(400);
      });

      it('returns 200 for valid ISO 8601 dates and when omitted', async () => {
        const omitted = await request(app.getHttpServer()).get(path);
        expect(omitted.status).toBe(200);

        const valid = await request(app.getHttpServer())
          .get(path)
          .query({ from: '2026-01-01', to: '2026-12-31' });
        expect(valid.status).toBe(200);
      });
    },
  );

  describe.each(asOfEndpoints)('GET %s (AsOfQueryDto)', (path) => {
    it('returns 400 when asOf is not a valid ISO 8601 date', async () => {
      const bad = await request(app.getHttpServer())
        .get(path)
        .query({ asOf: 'not-a-date' });
      expect(bad.status).toBe(400);
    });

    it('returns 200 for valid ISO 8601 asOf and when omitted', async () => {
      const omitted = await request(app.getHttpServer()).get(path);
      expect(omitted.status).toBe(200);

      const valid = await request(app.getHttpServer())
        .get(path)
        .query({ asOf: '2026-06-30' });
      expect(valid.status).toBe(200);
    });
  });
});
