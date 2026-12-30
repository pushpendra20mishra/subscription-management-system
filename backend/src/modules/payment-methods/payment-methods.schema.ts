import { z } from 'zod';

const cardSchema = z.object({
  number: z.string().min(1),
  expMonth: z.number().int(),
  expYear: z.number().int(),
  cvv: z.string().min(1),
});

export const updatePaymentMethodSchema = z.object({
  card: cardSchema,
});
