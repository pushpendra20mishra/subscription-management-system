import type { Pool } from 'pg';
import type { SimulatedClock } from '@/utils/clock.js';
import { config } from '@/config.js';
import { withTransaction } from '@/db/transaction.js';
import { addBillingPeriod, billingDay } from '@/domain/dates.js';
import { assertTransition } from '@/domain/subscription-state.js';
import { badRequest, conflict, notFound, paymentRequired } from '@/shared/errors.js';
import { readIdempotency, storeIdempotency } from '@/shared/idempotency.js';
import { toPublicPaymentMethod } from '@/shared/payment-method.js';
import type { PaymentGateway } from '@/types/gateway.js';
import type { InvoiceRecord, PaymentMethodRecord, SubscriptionRecord } from '@/types/records.js';
import type { ServiceResult, SubscribeInput, SubscribeResult } from '@/types/requests.js';
import { simulatedTimestamp } from '@/utils/dates.js';
import { fingerprintPayload } from '@/utils/hash.js';
import { createId } from '@/utils/ids.js';
import { planPriceCents } from '@/utils/money.js';
import { InvoicesRepository } from '@/modules/invoices/invoices.repository.js';
import { PaymentMethodsRepository } from '@/modules/payment-methods/payment-methods.repository.js';
import { PlansRepository } from '@/modules/plans/plans.repository.js';
import { SubscriptionsRepository } from '@/modules/subscriptions/subscriptions.repository.js';
import {
  assertOwnedOpenSubscription,
  assertPlanChangeAllowed,
  buildPlanChangePreview,
} from '@/modules/subscriptions/subscription.rules.js';

export type { SubscribeInput, SubscribeResult };

export class SubscriptionService {
  constructor(
    private readonly db: Pool,
    private readonly clock: SimulatedClock,
    private readonly gateway: PaymentGateway,
  ) {}

  async subscribe(input: SubscribeInput): Promise<ServiceResult> {
    if (!input.idempotencyKey.trim()) {
      throw badRequest('IDEMPOTENCY_KEY_REQUIRED', 'Idempotency-Key header is required.');
    }

    const fingerprint = fingerprintPayload({
      planId: input.planId,
      billingCycle: input.billingCycle,
      card: input.card,
    });

    const result = await withTransaction(this.db, async (client) => {
      await this.clock.lock(client);
      const today = await this.clock.today(client);
      const createdAt = simulatedTimestamp(today);
      await client.query('SELECT id FROM users WHERE id = $1 FOR UPDATE', [config.demoUserId]);

      const replay = await readIdempotency(
        client,
        input.idempotencyKey,
        fingerprint,
        'This idempotency key was already used with a different subscribe payload.',
      );
      if (replay) return replay;

      const plan = await new PlansRepository(client).getById(input.planId);
      if (!plan) throw notFound('PLAN_NOT_FOUND', 'The selected plan does not exist.');

      const subscriptions = new SubscriptionsRepository(client);
      const open = await subscriptions.findOpenByUserId(config.demoUserId, true);
      if (open) throw conflict('SUBSCRIPTION_EXISTS', 'An active or past-due subscription already exists.');

      const amountCents = planPriceCents(plan, input.billingCycle);
      const description = `${plan.name} ${input.billingCycle} subscription`;
      const token = await this.gateway.tokenize(input.card, client);
      const charge = await this.gateway.charge(
        { amountCents, paymentMethodToken: token.token, idempotencyKey: input.idempotencyKey },
        client,
      );

      if (charge.status === 'failed') {
        const invoice: InvoiceRecord = {
          id: createId('inv'),
          userId: config.demoUserId,
          subscriptionId: null,
          type: 'subscription_create',
          status: 'failed',
          amountCents,
          currency: 'USD',
          description: `Failed payment for ${description}`,
          createdAt,
        };
        await new InvoicesRepository(client).insert(invoice, invoice.description);
        const body = {
          error: { code: 'PAYMENT_FAILED', message: 'Card was declined. No subscription was created.' },
          invoice,
        };
        await storeIdempotency(client, input.idempotencyKey, fingerprint, 402, body, today);
        return { status: 402, body };
      }

      const paymentMethod: PaymentMethodRecord = {
        id: createId('pm'),
        userId: config.demoUserId,
        gatewayToken: token.token,
        last4: token.last4,
        brand: token.brand as PaymentMethodRecord['brand'],
        expMonth: token.expMonth,
        expYear: token.expYear,
        createdAt,
      };
      const subscription: SubscriptionRecord = {
        id: createId('sub'),
        userId: config.demoUserId,
        planId: plan.id,
        billingCycle: input.billingCycle,
        status: 'active',
        currentPeriodStart: today,
        currentPeriodEnd: addBillingPeriod(today, input.billingCycle),
        cancelAtPeriodEnd: false,
        pendingPlanId: null,
        retryCount: 0,
        renewalFailedOn: null,
        nextRetryAt: null,
        paymentMethodId: paymentMethod.id,
        cancelledAt: null,
        billingAnchorDay: billingDay(today),
        createdAt,
        updatedAt: createdAt,
      };
      const invoice: InvoiceRecord = {
        id: createId('inv'),
        userId: config.demoUserId,
        subscriptionId: subscription.id,
        type: 'subscription_create',
        status: 'paid',
        amountCents,
        currency: 'USD',
        description,
        createdAt,
      };

      await new PaymentMethodsRepository(client).insert(paymentMethod);
      await subscriptions.insert(subscription);
      await new InvoicesRepository(client).insert(invoice, description);

      const body = {
        subscription,
        invoice,
        plan,
        paymentMethod: toPublicPaymentMethod(paymentMethod),
      } satisfies SubscribeResult;
      await storeIdempotency(client, input.idempotencyKey, fingerprint, 201, body, today);
      return { status: 201, body };
    });

    if (result.status === 402) {
      throw paymentRequired('PAYMENT_FAILED', 'Card was declined. No subscription was created.', {
        invoice: (result.body as { invoice: InvoiceRecord }).invoice,
      });
    }
    return result;
  }

  async getCurrent() {
    const subscription = await new SubscriptionsRepository(this.db).findOpenByUserId(config.demoUserId);
    if (!subscription) return { subscription: null, plan: null, paymentMethod: null };

    const plan = await new PlansRepository(this.db).getById(subscription.planId);
    const paymentMethod = await new PaymentMethodsRepository(this.db).getById(subscription.paymentMethodId);
    return {
      subscription,
      plan,
      paymentMethod: paymentMethod ? toPublicPaymentMethod(paymentMethod) : null,
    };
  }

  async previewPlanChange(subscriptionId: string, planId: string) {
    if (!planId) throw badRequest('PLAN_ID_REQUIRED', 'planId is required.');

    const subscription = await new SubscriptionsRepository(this.db).findById(subscriptionId);
    assertOwnedOpenSubscription(subscription, subscriptionId);
    assertPlanChangeAllowed(subscription);

    const plans = new PlansRepository(this.db);
    const currentPlan = await plans.getById(subscription.planId);
    const nextPlan = await plans.getById(planId);
    if (!currentPlan || !nextPlan) throw notFound('PLAN_NOT_FOUND', 'The selected plan does not exist.');

    return buildPlanChangePreview(subscription, currentPlan, nextPlan, await this.clock.today());

  }

  async changePlan(subscriptionId: string, planId: string, idempotencyKey: string) {
    if (!idempotencyKey.trim()) {
      throw badRequest('IDEMPOTENCY_KEY_REQUIRED', 'Idempotency-Key header is required.');
    }
    if (!planId) throw badRequest('PLAN_ID_REQUIRED', 'planId is required.');

    const fingerprint = fingerprintPayload({ subscriptionId, planId });
    const result = await withTransaction(this.db, async (client) => {
      await this.clock.lock(client);
      const subscriptions = new SubscriptionsRepository(client);
      const subscription = await subscriptions.findByIdForUpdate(subscriptionId);

      const replay = await readIdempotency(
        client,
        idempotencyKey,
        fingerprint,
        'This idempotency key was already used with a different request payload.',
      );
      if (replay) return replay;

      assertOwnedOpenSubscription(subscription, subscriptionId);
      assertPlanChangeAllowed(subscription);

      const plans = new PlansRepository(client);
      const currentPlan = await plans.getById(subscription.planId);
      const nextPlan = await plans.getById(planId);
      if (!currentPlan || !nextPlan) throw notFound('PLAN_NOT_FOUND', 'The selected plan does not exist.');

      const today = await this.clock.today(client);
      const preview = buildPlanChangePreview(subscription, currentPlan, nextPlan, today);
      if (preview.kind === 'same') throw badRequest('PLAN_UNCHANGED', 'The subscription is already on this plan.');

      const updatedAt = simulatedTimestamp(today);
      if (preview.kind === 'downgrade') {
        const updated: SubscriptionRecord = { ...subscription, pendingPlanId: nextPlan.id, updatedAt };
        await subscriptions.update(updated);
        const body = { subscription: updated, plan: currentPlan, pendingPlan: nextPlan, invoice: null };
        await storeIdempotency(client, idempotencyKey, fingerprint, 200, body, today);
        return { status: 200, body };
      }

      const paymentMethod = await new PaymentMethodsRepository(client).getById(subscription.paymentMethodId);
      if (!paymentMethod) {
        throw notFound('PAYMENT_METHOD_NOT_FOUND', 'No payment method is attached to this subscription.');
      }

      const amountCents = Math.max(0, preview.proration?.netCents ?? 0);
      const charge = amountCents === 0
        ? { status: 'succeeded' as const }
        : await this.gateway.charge(
            { amountCents, paymentMethodToken: paymentMethod.gatewayToken, idempotencyKey },
            client,
          );

      const invoice: InvoiceRecord = {
        id: createId('inv'),
        userId: config.demoUserId,
        subscriptionId: subscription.id,
        type: 'proration',
        status: charge.status === 'succeeded' ? 'paid' : 'failed',
        amountCents,
        currency: 'USD',
        description: charge.status === 'succeeded'
          ? `Upgrade from ${currentPlan.name} to ${nextPlan.name}`
          : `Failed upgrade from ${currentPlan.name} to ${nextPlan.name}`,
        createdAt: updatedAt,
      };
      const items = [
        { description: `Unused ${currentPlan.name} credit`, amountCents: -(preview.proration?.unusedCreditCents ?? 0) },
        { description: `Remaining ${nextPlan.name} charge`, amountCents: preview.proration?.remainingChargeCents ?? amountCents },
      ];
      await new InvoicesRepository(client).insert(invoice, items);

      if (charge.status === 'failed') {
        const body = {
          error: { code: 'PAYMENT_FAILED', message: 'Upgrade payment failed. The current plan is unchanged.' },
          invoice,
          subscription,
        };
        await storeIdempotency(client, idempotencyKey, fingerprint, 402, body, today);
        return { status: 402, body };
      }

      const updated: SubscriptionRecord = {
        ...subscription,
        planId: nextPlan.id,
        pendingPlanId: null,
        updatedAt,
      };
      await subscriptions.update(updated);
      const body = { subscription: updated, plan: nextPlan, pendingPlan: null, invoice };
      await storeIdempotency(client, idempotencyKey, fingerprint, 200, body, today);
      return { status: 200, body };
    });

    if (result.status === 402) {
      const failed = result.body as { invoice: InvoiceRecord; subscription: SubscriptionRecord };
      throw paymentRequired('PAYMENT_FAILED', 'Upgrade payment failed. The current plan is unchanged.', {
        invoice: failed.invoice,
        subscription: failed.subscription,
      });
    }
    return result;
  }

  async cancel(subscriptionId: string, mode: 'immediate' | 'period_end') {
    return withTransaction(this.db, async (client) => {
      await this.clock.lock(client);
      const subscriptions = new SubscriptionsRepository(client);
      const subscription = await subscriptions.findByIdForUpdate(subscriptionId);
      if (subscription?.userId === config.demoUserId && subscription.status === 'cancelled') {
        return { subscription };
      }
      assertOwnedOpenSubscription(subscription, subscriptionId);

      const today = await this.clock.today(client);
      const updatedAt = simulatedTimestamp(today);
      const cancelImmediately = mode === 'immediate' || subscription.status === 'past_due';

      if (cancelImmediately) {
        assertTransition(subscription.status, 'cancelled');
        const updated: SubscriptionRecord = {
          ...subscription,
          status: 'cancelled',
          cancelAtPeriodEnd: false,
          pendingPlanId: null,
          nextRetryAt: null,
          cancelledAt: today,
          updatedAt,
        };
        await subscriptions.update(updated);
        return { subscription: updated };
      }

      const updated: SubscriptionRecord = {
        ...subscription,
        cancelAtPeriodEnd: true,
        pendingPlanId: null,
        updatedAt,
      };
      await subscriptions.update(updated);
      return { subscription: updated };
    });
  }
}
