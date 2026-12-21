import { Request, Response } from 'express';
import { sanitizeInput } from '../../middleware/sanitize';

describe('request sanitization', () => {
  it('drops prototype-mutating keys while sanitizing string values', () => {
    const requestBody = JSON.parse(
      '{"__proto__":{"polluted":"yes"},"constructor":{"prototype":{"polluted":"yes"}},"content":"<script>alert(1)</script>safe"}'
    );
    const req = { body: requestBody, query: {}, params: {} } as Request;
    const next = jest.fn();

    sanitizeInput(req, {} as Response, next);

    const sanitizedBody = req.body as Record<string, unknown>;
    expect(Object.prototype.hasOwnProperty.call(sanitizedBody, '__proto__')).toBe(false);
    expect(Object.prototype.hasOwnProperty.call(sanitizedBody, 'constructor')).toBe(false);
    expect(sanitizedBody.polluted).toBeUndefined();
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    expect(sanitizedBody.content).toBe('safe');
    expect(next).toHaveBeenCalledTimes(1);
  });
});
