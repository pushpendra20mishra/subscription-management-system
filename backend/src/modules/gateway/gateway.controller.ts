import type { Request, Response } from 'express';
import type { z } from 'zod';
import type { PaymentGateway } from '@/types/gateway.js';
import type { tokenizeSchema } from '@/modules/gateway/gateway.schema.js';

export class GatewayController {
  constructor(private readonly gateway: PaymentGateway) {}

  tokenize = async (req: Request<Record<string, never>, unknown, z.infer<typeof tokenizeSchema>>, res: Response): Promise<void> => {
    const token = await this.gateway.tokenize(req.body);
    res.status(201).json(token);
  };
}
