import { z } from 'zod';

export const subscribeSchema = z.object({
  planId: z.string().min(1),
  billingCycle: z.enum(['monthly', 'yearly']),
  card: z.object({
    number: z.string().min(1),
    expMonth: z.number().int(),
    expYear: z.number().int(),
    cvv: z.string().min(1),
  }),
});

export const changePlanSchema = z.object({
  planId: z.string().min(1),
});

export const cancelSchema = z.object({
  mode: z.enum(['immediate', 'period_end']),
});

export const previewPlanChangeSchema = z.object({
  planId: z.string().min(1),
});
