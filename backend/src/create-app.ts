import cors from 'cors';
import express from 'express';
import type { Pool } from 'pg';
import { SimulatedClock } from '@/utils/clock.js';
import { MockPaymentGateway } from '@/gateway/mock-payment-gateway.js';
import { asyncHandler } from '@/shared/async-handler.js';
import { errorHandler } from '@/shared/http.js';
import { BillingService } from '@/modules/billing/billing.service.js';
import { createBillingRouter } from '@/modules/billing/billing.routes.js';
import { createInvoiceRouter } from '@/modules/invoices/invoices.routes.js';
import { PaymentMethodsService } from '@/modules/payment-methods/payment-methods.service.js';
import { createPaymentMethodRouter } from '@/modules/payment-methods/payment-methods.routes.js';
import { createPlanRouter } from '@/modules/plans/plans.routes.js';
import { SubscriptionService } from '@/modules/subscriptions/subscription.service.js';
import { createSubscriptionRouter } from '@/modules/subscriptions/subscriptions.routes.js';
import { createGatewayRouter } from '@/modules/gateway/gateway.routes.js';

export function createApp(db: Pool) {
  const app = express();
  const clock = new SimulatedClock(db);
  const gateway = new MockPaymentGateway(db, clock);
  const subscriptions = new SubscriptionService(db, clock, gateway);
  const billing = new BillingService(db, clock, gateway);
  const paymentMethods = new PaymentMethodsService(db, clock, gateway);

  app.use(cors());
  app.use(express.json({ limit: '1mb' }));

  app.get(
    '/api/health',
    asyncHandler(async (_req, res) => {
      await db.query('SELECT 1');
      res.status(200).json({
        status: 'ok',
        databaseStatus: 'healthy',
        appStatus: 'healthy',
      });
    }),
  );

  app.get(
    '/api/clock',
    asyncHandler(async (_req, res) => {
      res.status(200).json({ currentDate: await clock.today() });
    }),
  );

  app.use('/api/gateway', createGatewayRouter(gateway));
  app.use('/api/plans', createPlanRouter(db));
  app.use('/api/subscriptions', createSubscriptionRouter(subscriptions));
  app.use('/api/payment-method', createPaymentMethodRouter(paymentMethods));
  app.use('/api/invoices', createInvoiceRouter(db));
  app.use('/api/billing', createBillingRouter(billing));

  app.use((_req, res) => {
    res.status(404).json({
      error: {
        code: 'NOT_FOUND',
        message: 'Route not found.',
      },
    });
  });

  app.use(errorHandler);

  return app;
}
