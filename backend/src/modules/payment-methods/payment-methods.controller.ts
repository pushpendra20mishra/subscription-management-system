import type { Request, Response } from 'express';
import type { z } from 'zod';
import type { PaymentMethodsService } from '@/modules/payment-methods/payment-methods.service.js';
import type { updatePaymentMethodSchema } from '@/modules/payment-methods/payment-methods.schema.js';

export class PaymentMethodsController {
  constructor(private readonly service: PaymentMethodsService) {}

  update = async (
    req: Request<Record<string, never>, unknown, z.infer<typeof updatePaymentMethodSchema>>,
    res: Response,
  ): Promise<void> => {
    res.json(await this.service.updatePaymentMethod(req.body.card));
  };
}
