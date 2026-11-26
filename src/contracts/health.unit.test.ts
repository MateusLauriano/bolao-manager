import { describe, expect, it } from 'vitest';
import { healthResponseSchema } from './health.js';

describe('healthResponseSchema', () => {
  it('accepts the health response contract', () =>
    expect(healthResponseSchema.parse({ status: 'ok' })).toEqual({ status: 'ok' }));
});
