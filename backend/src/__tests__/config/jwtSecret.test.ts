import { getJwtExpiry, getJwtSecret } from '../../../../packages/auth-middleware/src';

describe('JWT secret configuration', () => {
  const originalNodeEnv = process.env.NODE_ENV;

  afterEach(() => {
    if (originalNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = originalNodeEnv;
  });

  it('fails when no JWT secret is configured', () => {
    process.env.NODE_ENV = 'test';

    expect(() => getJwtSecret('')).toThrow('JWT_SECRET must be configured');
  });

  it('requires at least 32 bytes for production JWT secrets', () => {
    process.env.NODE_ENV = 'production';

    expect(() => getJwtSecret('short')).toThrow('at least 32 bytes in production');
    expect(getJwtSecret('a'.repeat(32))).toBe('a'.repeat(32));
  });

  it('accepts valid JWT expiry values and rejects invalid durations', () => {
    expect(getJwtExpiry('15m')).toBe('15m');
    expect(getJwtExpiry('3600')).toBe(3600);
    expect(() => getJwtExpiry('0')).toThrow('JWT_EXPIRE must be a positive number');
    expect(() => getJwtExpiry('forever')).toThrow('JWT_EXPIRE must be a positive number');
  });
});
