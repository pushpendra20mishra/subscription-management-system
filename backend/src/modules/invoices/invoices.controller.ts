import type { Request, Response } from 'express';
import type { Pool } from 'pg';
import { config } from '@/config.js';
import { InvoicesRepository } from '@/modules/invoices/invoices.repository.js';

export class InvoicesController {
  constructor(private readonly db: Pool) {}

  list = async (_req: Request, res: Response): Promise<void> => {
    res.json({ invoices: await new InvoicesRepository(this.db).listByUserId(config.demoUserId) });
  };
}
