import { Router } from 'express';
import type { Pool } from 'pg';
import { asyncHandler } from '@/shared/async-handler.js';
import { PlansController } from '@/modules/plans/plans.controller.js';
import { resourceSchema } from '@/shared/request-schema.js';
import { validateResource } from '@/shared/validate-resource.js';
import { listPlansSchema } from '@/modules/plans/plans.schema.js';

export function createPlanRouter(db: Pool): Router {
  const router = Router();
  const controller = new PlansController(db);

  router.get('/', validateResource(resourceSchema(listPlansSchema)), asyncHandler(controller.list));

  return router;
}
