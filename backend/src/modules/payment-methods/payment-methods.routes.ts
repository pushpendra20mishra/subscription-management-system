import { Router } from 'express';
import { asyncHandler } from '@/shared/async-handler.js';
import { PaymentMethodsController } from '@/modules/payment-methods/payment-methods.controller.js';
import type { PaymentMethodsService } from '@/modules/payment-methods/payment-methods.service.js';
import { resourceSchema, emptyObjectSchema } from '@/shared/request-schema.js';
import { validateResource } from '@/shared/validate-resource.js';
import { updatePaymentMethodSchema } from '@/modules/payment-methods/payment-methods.schema.js';

export function createPaymentMethodRouter(service: PaymentMethodsService): Router {
  const router = Router();
  const controller = new PaymentMethodsController(service);

  router.put(
    '/',
    validateResource(resourceSchema(updatePaymentMethodSchema, emptyObjectSchema, emptyObjectSchema)),
    asyncHandler(controller.update),
  );

  return router;
}
