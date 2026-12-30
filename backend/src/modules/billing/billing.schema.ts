import { z } from 'zod';

export const simulateSchema = z.object({
  days: z.number().int().nonnegative().max(3650).optional(),
});
