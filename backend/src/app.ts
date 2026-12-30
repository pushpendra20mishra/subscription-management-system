import cors from 'cors';
import express from 'express';
import type { Pool } from 'pg';
import { SimulatedClock } from '@/clock.js';
import { createGatewayRouter } from '@/gateway/gateway.routes.js';
import { MockPaymentGateway } from '@/gateway/mock-payment-gateway.js';
import { asyncHandler } from '@/helpers/async-handler.js';
import { errorHandler } from '@/helpers/http.js';
import { BillingService } from '@/modules/billing/billing.service.js';
import { createBillingRouter } from '@/modules/billing/billing.routes.js';
import { createInvoiceRouter } from '@/modules/invoices/invoices.routes.js';
import { PlansRepository } from '@/modules/plans/plans.repository.js';
import { createPaymentMethodRouter } from '@/modules/subscriptions/payment-method.routes.js';
import { SubscriptionService } from '@/modules/subscriptions/subscription.service.js';
import { createSubscriptionRouter } from '@/modules/subscriptions/subscriptions.routes.js';

export function createApp(db: Pool) {
  const app = express();

  // Dependencies
  const clock = new SimulatedClock(db);
  const plans = new PlansRepository(db);
  const gateway = new MockPaymentGateway(db, clock);
  const subscriptions = new SubscriptionService(db, clock, gateway);
  const billing = new BillingService(db, clock, gateway);

  app.use(cors());
  app.use(express.json());

  app.get(
    '/api/health',
    asyncHandler(async (_req, res) => {
      await db.query('SELECT 1');
      res.status(200).json({ status: 'ok' });
    }),
  );

  app.get(
    '/api/clock',
    asyncHandler(async (_req, res) => {
      res.status(200).json({ currentDate: await clock.today() });
    }),
  );

  app.get(
    '/api/plans',
    asyncHandler(async (_req, res) => {
      res.status(200).json({ plans: await plans.list() });
    }),
  );

  app.use('/api/gateway', createGatewayRouter(gateway));
  app.use('/api/subscriptions', createSubscriptionRouter(subscriptions));
  app.use('/api/payment-method', createPaymentMethodRouter(subscriptions));
  app.use('/api/invoices', createInvoiceRouter(subscriptions));
  app.use('/api/billing', createBillingRouter(billing));
  app.use(errorHandler);

  // No route found

  return app;
}
