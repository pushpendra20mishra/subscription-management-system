import { z } from 'zod';

export const tokenizeSchema = z.object({
  number: z.string().min(1),
  expMonth: z.number().int(),
  expYear: z.number().int(),
  cvv: z.string().min(1),
});
