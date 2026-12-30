import type { Request, Response } from 'express';
import type { z } from 'zod';
import type { BillingService } from '@/modules/billing/billing.service.js';
import type { simulateSchema } from '@/modules/billing/billing.schema.js';

export class BillingController {
  constructor(private readonly service: BillingService) {}

  simulate = async (req: Request<Record<string, never>, unknown, z.infer<typeof simulateSchema>>, res: Response): Promise<void> => {
    res.json(await this.service.simulate(req.body));
  };
}
