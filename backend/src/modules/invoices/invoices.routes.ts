import { Router } from 'express';
import { asyncHandler } from '@/helpers/async-handler.js';
import type { SubscriptionService } from '@/modules/subscriptions/subscription.service.js';

export function createInvoiceRouter(service: SubscriptionService): Router {
  const router = Router();

  router.get(
    '/',
    asyncHandler(async (_req, res) => {
      res.json({ invoices: await service.listInvoices() });
    }),
  );

  return router;
}
