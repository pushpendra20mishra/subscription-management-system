import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler } from '@/helpers/async-handler.js';
import { badRequest } from '@/helpers/errors.js';
import type { SubscriptionService } from '@/modules/subscriptions/subscription.service.js';

const cardSchema = z.object({
  card: z.object({
    number: z.string().min(1),
    expMonth: z.number().int(),
    expYear: z.number().int(),
    cvv: z.string().min(1),
  }),
});

export function createPaymentMethodRouter(service: SubscriptionService): Router {
  const router = Router();

  router.put(
    '/',
    asyncHandler(async (req, res) => {
      const parsed = cardSchema.safeParse(req.body);
      if (!parsed.success) {
        throw badRequest('INVALID_CARD_DETAILS', 'Card number, expiry, and CVV are required.');
      }
      res.json(await service.updatePaymentMethod(parsed.data.card));
    }),
  );

  return router;
}
