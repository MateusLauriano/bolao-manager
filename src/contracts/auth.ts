import { z } from 'zod';

export const loginSchema = z.strictObject({
  login: z.string().trim().toLowerCase().min(1).max(100),
  password: z.string().min(1).max(256),
});

export const sessionSchema = z.object({
  pool: z.object({ id: z.uuid(), name: z.string() }),
});
