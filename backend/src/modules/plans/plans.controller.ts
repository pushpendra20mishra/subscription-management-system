import type { Request, Response } from 'express';
import type { Pool } from 'pg';
import { PlansRepository } from '@/modules/plans/plans.repository.js';

export class PlansController {
  constructor(private readonly db: Pool) {}

  list = async (_req: Request, res: Response): Promise<void> => {
    res.status(200).json({ plans: await new PlansRepository(this.db).list() });
  };
}
