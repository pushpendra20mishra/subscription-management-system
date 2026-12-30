import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler } from '@/helpers/async-handler.js';
import { badRequest } from '@/helpers/errors.js';
import type { PaymentGateway } from '@/types/gateway.js';

const tokenizeSchema = z.object({
  number: z.string().min(1),
  expMonth: z.number().int(),
  expYear: z.number().int(),
  cvv: z.string().min(1),
});

export function createGatewayRouter(gateway: PaymentGateway): Router {
  const router = Router();

  router.post(
    '/tokens',
    asyncHandler(async (req, res) => {
      const parsed = tokenizeSchema.safeParse(req.body);
      if (!parsed.success) {
        throw badRequest('INVALID_CARD_DETAILS', 'Card number, expiry, and CVV are required.');
      }

      const token = await gateway.tokenize(parsed.data);
      res.status(201).json(token);
    }),
  );

  return router;
}
