export function buildSecurityHeaders(isHttps: boolean): Record<string, string> {
  const headers: Record<string, string> = {
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=(self)',
    'Cross-Origin-Opener-Policy': 'same-origin-allow-popups',
    'Content-Security-Policy': [
      "default-src 'self'",
      "script-src 'self'",
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: blob: https://*.tile.openstreetmap.org https://lh3.googleusercontent.com",
      "font-src 'self' data:",
      "connect-src 'self' https://nominatim.openstreetmap.org",
      "frame-ancestors 'none'",
      "base-uri 'self'",
      "form-action 'self'"
    ].join('; ')
  };

  if (isHttps) {
    headers['Strict-Transport-Security'] = 'max-age=31536000; includeSubDomains';
  }
  return headers;
}

export interface RateLimiter {
  check: (key: string, nowMs?: number) => { allowed: boolean; retryAfterSeconds: number };
}

export function createRateLimiter(options: {
  maxRequests: number;
  windowMs: number;
}): RateLimiter {
  const hits = new Map<string, number[]>();

  return {
    check(key: string, nowMs = Date.now()) {
      const cutoff = nowMs - options.windowMs;
      const prev = (hits.get(key) || []).filter((ts) => ts > cutoff);
      if (prev.length >= options.maxRequests) {
        const oldest = prev[0] || nowMs;
        const retryAfterSeconds = Math.max(1, Math.ceil((oldest + options.windowMs - nowMs) / 1000));
        hits.set(key, prev);
        return { allowed: false, retryAfterSeconds };
      }
      prev.push(nowMs);
      hits.set(key, prev);

      // Periodic pruning to avoid unbounded memory growth
      if (hits.size > 1000) {
        for (const [k, timestamps] of hits.entries()) {
          if (timestamps.every((ts) => ts <= cutoff)) hits.delete(k);
        }
      }

      return { allowed: true, retryAfterSeconds: 0 };
    }
  };
}
