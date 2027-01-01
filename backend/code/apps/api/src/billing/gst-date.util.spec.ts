import { dateOnlyTransformer, normalizeDateOnly, todayInIndia } from './gst-date.util.js';

describe('GST effective-date utilities', () => {
  it('computes today in India (Asia/Kolkata), not the UTC/server date', () => {
    expect(todayInIndia(new Date('2027-01-01T18:29:59.000Z'))).toBe('2027-01-01');
    expect(todayInIndia(new Date('2027-01-01T18:30:00.000Z'))).toBe('2027-01-02');
    expect(todayInIndia(new Date('2026-12-31T18:30:00.000Z'))).toBe('2027-01-01');
  });

  it('accepts valid YYYY-MM-DD dates and rejects malformed or impossible calendar dates', () => {
    expect(normalizeDateOnly('2027-02-01')).toBe('2027-02-01');
    expect(normalizeDateOnly('2028-02-29')).toBe('2028-02-29');
    expect(() => normalizeDateOnly('2027-02-29')).toThrow(/not a valid calendar date/);
    expect(() => normalizeDateOnly('2027-02-30')).toThrow(/not a valid calendar date/);
    expect(() => normalizeDateOnly('2027-13-01')).toThrow(/not a valid calendar date/);
    expect(() => normalizeDateOnly('2027-1-1')).toThrow(/YYYY-MM-DD/);
    expect(() => normalizeDateOnly('not-a-date')).toThrow(/YYYY-MM-DD/);
    expect(() => normalizeDateOnly('2027-02-01T00:00:00Z')).toThrow(/YYYY-MM-DD/);
  });

  it('transforms Postgres date values to YYYY-MM-DD without an IST off-by-one shift', () => {
    // node-postgres returns a date as local midnight — the local calendar date must be kept.
    expect(dateOnlyTransformer.from(new Date(2027, 1, 1))).toBe('2027-02-01');
    expect(dateOnlyTransformer.from('2027-02-01')).toBe('2027-02-01');
    expect(dateOnlyTransformer.from(null)).toBeNull();
  });
});
