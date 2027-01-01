import { escapeCsvField, toCsv } from './gst-summary-csv.util.js';

describe('GST summary CSV serialization (pure)', () => {
  it('leaves plain fields untouched and quotes fields with commas, quotes, or newlines', () => {
    expect(escapeCsvField('plain')).toBe('plain');
    expect(escapeCsvField(null)).toBe('');
    expect(escapeCsvField(undefined)).toBe('');
    expect(escapeCsvField(123.45)).toBe('123.45');
    expect(escapeCsvField('with,comma')).toBe('"with,comma"');
    expect(escapeCsvField('say "hi"')).toBe('"say ""hi"""');
    expect(escapeCsvField('line\nbreak')).toBe('"line\nbreak"');
  });

  it('emits a header row plus CRLF-terminated data rows, preserving column order', () => {
    const csv = toCsv(
      [
        { hsnSacCode: '3004', taxPercent: 12, note: 'a,b' },
        { hsnSacCode: '9993', taxPercent: 18, note: null },
      ],
      ['hsnSacCode', 'taxPercent', 'note'],
    );
    expect(csv).toBe('hsnSacCode,taxPercent,note\r\n3004,12,"a,b"\r\n9993,18,\r\n');
  });
});
