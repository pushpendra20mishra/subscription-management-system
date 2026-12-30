import { Router } from 'express';
import { asyncHandler } from '@/shared/async-handler.js';
import { BillingController } from '@/modules/billing/billing.controller.js';
import type { BillingService } from '@/modules/billing/billing.service.js';
import { resourceSchema } from '@/shared/request-schema.js';
import { validateResource } from '@/shared/validate-resource.js';
import { simulateSchema } from '@/modules/billing/billing.schema.js';

export function createBillingRouter(service: BillingService): Router {
  const router = Router();
  const controller = new BillingController(service);

  router.post(
    '/simulate',
    validateResource(resourceSchema(simulateSchema)),
    asyncHandler(controller.simulate),
  );

  return router;
}
