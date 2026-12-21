import { getAllowedOrigins, isAllowedOrigin } from '../../config/cors';

describe('backend CORS origin configuration', () => {
  it('allows explicitly configured origins but rejects unrelated Vercel deployments', () => {
    const allowedOrigins = getAllowedOrigins(
      'https://preview-123.vercel.app,https://staging.korrectng.ng'
    );

    expect(isAllowedOrigin('https://preview-123.vercel.app', allowedOrigins)).toBe(true);
    expect(isAllowedOrigin('https://staging.korrectng.ng', allowedOrigins)).toBe(true);
    expect(isAllowedOrigin('https://attacker.vercel.app', allowedOrigins)).toBe(false);
    expect(isAllowedOrigin('https://korrectng.ng.attacker.example', allowedOrigins)).toBe(false);
  });

  it('allows requests without an Origin header and retains the production site allowlist', () => {
    const allowedOrigins = getAllowedOrigins();

    expect(isAllowedOrigin(undefined, allowedOrigins)).toBe(true);
    expect(isAllowedOrigin('https://korrectng.ng', allowedOrigins)).toBe(true);
    expect(isAllowedOrigin('https://www.korrectng.ng', allowedOrigins)).toBe(true);
  });

  it('rejects invalid configured origin schemes', () => {
    expect(() => getAllowedOrigins('javascript:alert(1)')).toThrow('Invalid CLIENT_URL origin');
  });
});
