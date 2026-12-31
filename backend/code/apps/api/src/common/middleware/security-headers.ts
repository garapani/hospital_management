import type { NextFunction, Request, Response } from 'express';

/**
 * Minimal security-headers middleware (helmet is not installed in backend/code/package.json).
 * Sets baseline defensive headers on every response; adds HSTS only in production or when the
 * request arrived over HTTPS so plain-HTTP local development is never pinned to HTTPS.
 */
export function createSecurityHeadersMiddleware() {
  return (req: Request, res: Response, next: NextFunction): void => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'no-referrer');

    const isHttps =
      req.secure ||
      String(req.headers['x-forwarded-proto'] ?? '')
        .split(',')[0]
        .trim()
        .toLowerCase() === 'https';

    if (process.env['NODE_ENV'] === 'production' || isHttps) {
      res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    }

    next();
  };
}
