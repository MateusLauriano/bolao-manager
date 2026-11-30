import { z } from 'zod';
import { normalizeEmail } from './bolao.js';

export const accessEmail = z.string().transform(normalizeEmail).pipe(z.email());
export const requestCodeSchema = z.strictObject({ email: accessEmail });
export const verifyCodeSchema = requestCodeSchema.extend({ code: z.string().regex(/^\d{6}$/) });
export const participantSessionSchema = z.object({
  enabled: z.boolean(),
  participant: z.object({ name: z.string() }).nullable(),
});
