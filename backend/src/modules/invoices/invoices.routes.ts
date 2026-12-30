import { Router } from 'express';
import type { Pool } from 'pg';
import { asyncHandler } from '@/shared/async-handler.js';
import { InvoicesController } from '@/modules/invoices/invoices.controller.js';
import { resourceSchema } from '@/shared/request-schema.js';
import { validateResource } from '@/shared/validate-resource.js';
import { listInvoicesSchema } from '@/modules/invoices/invoices.schema.js';

export function createInvoiceRouter(db: Pool): Router {
  const router = Router();
  const controller = new InvoicesController(db);

  router.get(
    '/',
    validateResource(resourceSchema(listInvoicesSchema)),
    asyncHandler(controller.list),
  );

  return router;
}
