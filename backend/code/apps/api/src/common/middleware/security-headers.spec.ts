import type { NextFunction, Request, Response } from 'express';
import { createSecurityHeadersMiddleware } from './security-headers.js';

function createMockRes() {
  const headers = new Map<string, string>();
  const res = {
    setHeader(name: string, value: string) {
      headers.set(name, value);
    },
  } as unknown as Response;
  return { res, headers };
}

describe('createSecurityHeadersMiddleware', () => {
  const originalNodeEnv = process.env['NODE_ENV'];
  const middleware = createSecurityHeadersMiddleware();

  afterEach(() => {
    if (originalNodeEnv === undefined) {
      delete process.env['NODE_ENV'];
    } else {
      process.env['NODE_ENV'] = originalNodeEnv;
    }
  });

  it('sets baseline security headers and omits HSTS over plain HTTP outside production', () => {
    process.env['NODE_ENV'] = 'development';
    const req = { secure: false, headers: {} } as unknown as Request;
    const { res, headers } = createMockRes();
    const next = jest.fn() as NextFunction;

    middleware(req, res, next);

    expect(headers.get('X-Content-Type-Options')).toBe('nosniff');
    expect(headers.get('X-Frame-Options')).toBe('DENY');
    expect(headers.get('Referrer-Policy')).toBe('no-referrer');
    expect(headers.has('Strict-Transport-Security')).toBe(false);
    expect(next).toHaveBeenCalledTimes(1);
  });

  it('sets HSTS when NODE_ENV is production', () => {
    process.env['NODE_ENV'] = 'production';
    const req = { secure: false, headers: {} } as unknown as Request;
    const { res, headers } = createMockRes();
    const next = jest.fn() as NextFunction;

    middleware(req, res, next);

    expect(headers.get('Strict-Transport-Security')).toBe('max-age=31536000; includeSubDomains');
    expect(next).toHaveBeenCalledTimes(1);
  });

  it('sets HSTS when x-forwarded-proto is https', () => {
    process.env['NODE_ENV'] = 'development';
    const req = {
      secure: false,
      headers: { 'x-forwarded-proto': 'https, http' },
    } as unknown as Request;
    const { res, headers } = createMockRes();
    const next = jest.fn() as NextFunction;

    middleware(req, res, next);

    expect(headers.get('Strict-Transport-Security')).toBe('max-age=31536000; includeSubDomains');
    expect(next).toHaveBeenCalledTimes(1);
  });
});
