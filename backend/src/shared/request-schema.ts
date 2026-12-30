import { z } from 'zod';

export const emptyObjectSchema = z.object({}).strict();
export const idempotencyHeaderSchema = z.object({
  'idempotency-key': z.string().min(1),
}).passthrough();

export function resourceSchema(
  body: z.ZodTypeAny,
  query: z.ZodTypeAny = z.record(z.unknown()),
  params: z.ZodTypeAny = z.record(z.unknown()),
  headers: z.ZodTypeAny = z.record(z.unknown()),
) {
  return z.object({ body, query, params, headers });
}
