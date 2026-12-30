import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler } from '@/helpers/async-handler.js';
import { badRequest } from '@/helpers/errors.js';
import type { SubscriptionService } from '@/modules/subscriptions/subscription.service.js';

const subscribeSchema = z.object({
  planId: z.string().min(1),
  billingCycle: z.enum(['monthly', 'yearly']),
  card: z.object({
    number: z.string().min(1),
    expMonth: z.number().int(),
    expYear: z.number().int(),
    cvv: z.string().min(1),
  }),
});

const changePlanSchema = z.object({
  planId: z.string().min(1),
});

const cancelSchema = z.object({
  mode: z.enum(['immediate', 'period_end']),
});

export function createSubscriptionRouter(service: SubscriptionService): Router {
  const router = Router();

  router.post(
    '/',
    asyncHandler(async (req, res) => {
      const parsed = subscribeSchema.safeParse(req.body);
      if (!parsed.success) {
        throw badRequest('INVALID_SUBSCRIBE_REQUEST', 'Plan, billing cycle, and card details are required.');
      }
      const result = await service.subscribe({
        ...parsed.data,
        idempotencyKey: String(req.header('Idempotency-Key') ?? ''),
      });
      res.status(result.status).json(result.body);
    }),
  );

  router.get(
    '/current',
    asyncHandler(async (_req, res) => {
      res.json(await service.getCurrent());
    }),
  );

  router.get(
    '/:id/preview',
    asyncHandler(async (req, res) => {
      const planId = String(req.query.planId ?? '');
      res.json(await service.previewPlanChange(String(req.params.id), planId));
    }),
  );

  router.post(
    '/:id/change-plan',
    asyncHandler(async (req, res) => {
      const parsed = changePlanSchema.safeParse(req.body);
      if (!parsed.success) {
        throw badRequest('INVALID_PLAN_CHANGE', 'planId is required.');
      }
      const result = await service.changePlan(
        String(req.params.id),
        parsed.data.planId,
        String(req.header('Idempotency-Key') ?? ''),
      );
      res.status(result.status).json(result.body);
    }),
  );

  router.post(
    '/:id/cancel',
    asyncHandler(async (req, res) => {
      const parsed = cancelSchema.safeParse(req.body);
      if (!parsed.success) {
        throw badRequest('INVALID_CANCEL_MODE', 'Cancel mode must be immediate or period_end.');
      }
      res.json(await service.cancel(String(req.params.id), parsed.data.mode));
    }),
  );

  return router;
}
