import { Router } from 'express';
import { asyncHandler } from '@/shared/async-handler.js';
import { resourceSchema } from '@/shared/request-schema.js';
import { validateResource } from '@/shared/validate-resource.js';
import { GatewayController } from '@/modules/gateway/gateway.controller.js';
import type { PaymentGateway } from '@/types/gateway.js';
import { tokenizeSchema } from '@/modules/gateway/gateway.schema.js';

export function createGatewayRouter(gateway: PaymentGateway): Router {
  const router = Router();
  const controller = new GatewayController(gateway);

  router.post(
    '/tokens',
    validateResource(resourceSchema(tokenizeSchema)),
    asyncHandler(controller.tokenize),
  );

  return router;
}
