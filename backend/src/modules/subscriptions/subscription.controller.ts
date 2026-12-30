import type { Request, Response } from 'express';
import type { z } from 'zod';
import type { SubscriptionService } from '@/modules/subscriptions/subscription.service.js';
import type { cancelSchema, changePlanSchema, previewPlanChangeSchema, subscribeSchema } from '@/modules/subscriptions/subscriptions.schema.js';

export class SubscriptionController {
  constructor(private readonly service: SubscriptionService) {}

  subscribe = async (req: Request<Record<string, never>, unknown, z.infer<typeof subscribeSchema>>, res: Response): Promise<void> => {
    const result = await this.service.subscribe({
      ...req.body,
      idempotencyKey: String(req.header('Idempotency-Key') ?? ''),
    });
    res.status(result.status).json(result.body);
  };

  getCurrent = async (_req: Request, res: Response): Promise<void> => {
    res.json(await this.service.getCurrent());
  };

  previewPlanChange = async (
    req: Request<{ id: string }, unknown, Record<string, never>, z.infer<typeof previewPlanChangeSchema>>,
    res: Response,
  ): Promise<void> => {
    res.json(await this.service.previewPlanChange(req.params.id, req.query.planId));
  };

  changePlan = async (
    req: Request<{ id: string }, unknown, z.infer<typeof changePlanSchema>>,
    res: Response,
  ): Promise<void> => {
    const result = await this.service.changePlan(
      req.params.id,
      req.body.planId,
      String(req.header('Idempotency-Key') ?? ''),
    );
    res.status(result.status).json(result.body);
  };

  cancel = async (
    req: Request<{ id: string }, unknown, z.infer<typeof cancelSchema>>,
    res: Response,
  ): Promise<void> => {
    res.json(await this.service.cancel(req.params.id, req.body.mode));
  };
}
