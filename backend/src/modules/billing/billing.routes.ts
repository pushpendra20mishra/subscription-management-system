import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler } from '@/helpers/async-handler.js';
import { badRequest } from '@/helpers/errors.js';
import type { BillingService } from '@/modules/billing/billing.service.js';

const simulateSchema = z.object({
  days: z.number().int().nonnegative().optional(),
});

export function createBillingRouter(service: BillingService): Router {
  const router = Router();

  router.post(
    '/simulate',
    asyncHandler(async (req, res) => {
      const body = req.body ?? {};
      const parsed = simulateSchema.safeParse(body);
      if (!parsed.success) {
        throw badRequest('INVALID_SIMULATE_REQUEST', 'days must be a non-negative integer when provided.');
      }
      res.json(await service.simulate(parsed.data));
    }),
  );

  return router;
}
