import { BadRequestException } from '@nestjs/common';
import type { ValueTransformer } from 'typeorm';

const INDIA_TIME_ZONE = 'Asia/Kolkata';
const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

function parts(date: Date, timeZone: string): Record<string, string> {
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  const result: Record<string, string> = {};
  for (const part of formatter.formatToParts(date)) {
    if (part.type !== 'literal') {
      result[part.type] = part.value;
    }
  }
  return result;
}

/**
 * Current business date in India (Asia/Kolkata) as YYYY-MM-DD. GST effective dates are Indian
 * calendar dates, so "today" must not depend on the server process's UTC/local timezone (e.g.
 * 2027-01-01T18:30:00Z is already 2027-01-02 in India).
 */
export function todayInIndia(now: Date = new Date()): string {
  const p = parts(now, INDIA_TIME_ZONE);
  return `${p['year']}-${p['month']}-${p['day']}`;
}

/** Validates a YYYY-MM-DD calendar date (rejects 2027-02-30 etc.) and returns it unchanged. */
export function normalizeDateOnly(value: string): string {
  const trimmed = String(value ?? '').trim();
  if (!DATE_ONLY.test(trimmed)) {
    throw new BadRequestException('effectiveFrom must be a valid date in YYYY-MM-DD format');
  }
  const [year, month, day] = trimmed.split('-').map(Number);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  if (
    parsed.getUTCFullYear() !== year ||
    parsed.getUTCMonth() !== month - 1 ||
    parsed.getUTCDate() !== day
  ) {
    throw new BadRequestException(`effectiveFrom is not a valid calendar date: ${value}`);
  }
  return trimmed;
}

function localDateParts(date: Date): string {
  const year = String(date.getFullYear()).padStart(4, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * TypeORM transformer for Postgres `date` columns. node-postgres returns a `date` as a JS Date at
 * local midnight; `toISOString()` would shift it backwards a day in IST, so format the local
 * calendar parts instead. Strings pass through sliced to the date part.
 */
export const dateOnlyTransformer: ValueTransformer = {
  to: (value?: string | null) => value ?? null,
  from: (value?: string | Date | null) => {
    if (value === null || value === undefined) return value;
    if (typeof value === 'string') return value.slice(0, 10);
    return localDateParts(value);
  },
};
