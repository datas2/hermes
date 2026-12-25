import { describe, expect, it } from 'vitest';
import { parseAllowedEmails } from './config.js';
import { isAuthorizedEmail, signToken, verifyToken, type SessionUser } from './auth.js';

describe('server config & auth', () => {
  it('parses ALLOWED_EMAILS with roles and defaults', () => {
    const map = parseAllowedEmails(
      'Admin@Empresa.com:admin, fin@empresa.com:financeiro, vendas@empresa.com:comercial, solo@empresa.com'
    );

    expect(map.get('admin@empresa.com')).toBe('admin');
    expect(map.get('fin@empresa.com')).toBe('financeiro');
    expect(map.get('vendas@empresa.com')).toBe('comercial');
    expect(map.get('solo@empresa.com')).toBe('admin');
    expect(map.size).toBe(4);
  });

  it('validates email against allowlist case-insensitively', () => {
    const map = parseAllowedEmails('augusto@hermes.com:admin');
    expect(isAuthorizedEmail('AUGUSTO@hermes.com', map)).toEqual({
      allowed: true,
      role: 'admin'
    });
    expect(isAuthorizedEmail('intruso@hermes.com', map)).toEqual({
      allowed: false,
      role: null
    });
  });

  it('signs and verifies HMAC session tokens and rejects tampering', () => {
    const secret = 'test-secret-123';
    const payload: SessionUser = {
      email: 'augusto@hermes.com',
      name: 'Augusto',
      role: 'admin',
      exp: Date.now() + 60_000
    };

    const token = signToken(payload, secret);
    const decoded = verifyToken<SessionUser>(token, secret);
    expect(decoded).toEqual(payload);

    const tampered = `${token}x`;
    expect(verifyToken<SessionUser>(tampered, secret)).toBeNull();
    expect(verifyToken<SessionUser>(token, 'wrong-secret')).toBeNull();
  });
});
