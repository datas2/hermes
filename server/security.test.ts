import { describe, expect, it } from 'vitest';
import { loadConfig } from './config.js';
import { buildSecurityHeaders, createRateLimiter } from './security.js';

describe('server security', () => {
  it('builds strict security headers and adds HSTS only on HTTPS', () => {
    const httpHeaders = buildSecurityHeaders(false);
    expect(httpHeaders['X-Content-Type-Options']).toBe('nosniff');
    expect(httpHeaders['X-Frame-Options']).toBe('DENY');
    expect(httpHeaders['Content-Security-Policy']).toContain("frame-ancestors 'none'");
    expect(httpHeaders['Strict-Transport-Security']).toBeUndefined();

    const httpsHeaders = buildSecurityHeaders(true);
    expect(httpsHeaders['Strict-Transport-Security']).toContain('max-age=31536000');
  });

  it('enforces sliding-window rate limiting', () => {
    const limiter = createRateLimiter({ maxRequests: 2, windowMs: 1000 });
    expect(limiter.check('1.2.3.4', 100).allowed).toBe(true);
    expect(limiter.check('1.2.3.4', 200).allowed).toBe(true);
    const blocked = limiter.check('1.2.3.4', 300);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSeconds).toBeGreaterThanOrEqual(1);
    expect(limiter.check('1.2.3.4', 1500).allowed).toBe(true);
  });

  it('rejects weak SESSION_SECRET in production', () => {
    expect(() =>
      loadConfig({
        NODE_ENV: 'production',
        SESSION_SECRET: 'short'
      })
    ).toThrow();

    const valid = loadConfig({
      NODE_ENV: 'production',
      SESSION_SECRET: 'a-very-strong-random-secret-key-with-more-than-32-chars'
    });
    expect(valid.allowDevLogin).toBe(false);
  });
});
