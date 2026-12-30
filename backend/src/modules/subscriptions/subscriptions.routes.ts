import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler } from '@/shared/async-handler.js';
import { SubscriptionController } from '@/modules/subscriptions/subscription.controller.js';
import type { SubscriptionService } from '@/modules/subscriptions/subscription.service.js';
import { idempotencyHeaderSchema, resourceSchema } from '@/shared/request-schema.js';
import { validateResource } from '@/shared/validate-resource.js';
import {
  subscribeSchema,
  changePlanSchema,
  cancelSchema,
  previewPlanChangeSchema,
} from '@/modules/subscriptions/subscriptions.schema.js';

export function createSubscriptionRouter(service: SubscriptionService): Router {
  const router = Router();
  const controller = new SubscriptionController(service);

  router.post(
    '/',
    validateResource(resourceSchema(subscribeSchema, z.record(z.unknown()), z.record(z.unknown()), idempotencyHeaderSchema)),
    asyncHandler(controller.subscribe),
  );

  router.get('/current', asyncHandler(controller.getCurrent));

  router.get(
    '/:id/preview',
    validateResource(resourceSchema(z.object({}), previewPlanChangeSchema, z.object({ id: z.string().min(1) }))),
    asyncHandler(controller.previewPlanChange),
  );

  router.post(
    '/:id/change-plan',
    validateResource(resourceSchema(
      changePlanSchema,
      z.record(z.unknown()),
      z.object({ id: z.string().min(1) }),
      idempotencyHeaderSchema,
    )),
    asyncHandler(controller.changePlan),
  );

  router.post(
    '/:id/cancel',
    validateResource(resourceSchema(cancelSchema, z.record(z.unknown()), z.object({ id: z.string().min(1) }))),
    asyncHandler(controller.cancel),
  );

  return router;
}
