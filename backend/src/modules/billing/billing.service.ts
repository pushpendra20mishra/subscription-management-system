import type { Pool, PoolClient } from 'pg';
import type { SimulatedClock } from '@/utils/clock.js';
import { config } from '@/config.js';
import { withTransaction } from '@/db/transaction.js';
import { addBillingPeriod } from '@/domain/dates.js';
import { hasExhaustedRetries, nextRetryDate } from '@/domain/retry-policy.js';
import { assertTransition } from '@/domain/subscription-state.js';
import type { PaymentGateway } from '@/types/gateway.js';
import type { InvoiceRecord, SubscriptionRecord } from '@/types/records.js';
import type { SimulateInput } from '@/types/requests.js';
import { simulatedTimestamp } from '@/utils/dates.js';
import { createId } from '@/utils/ids.js';
import { planPriceCents } from '@/utils/money.js';
import { InvoicesRepository } from '@/modules/invoices/invoices.repository.js';
import { PaymentMethodsRepository } from '@/modules/payment-methods/payment-methods.repository.js';
import { PlansRepository } from '@/modules/plans/plans.repository.js';
import { SubscriptionsRepository } from '@/modules/subscriptions/subscriptions.repository.js';

export type { SimulateInput };

const MAX_DUE_EVENT_STEPS = 500;

export class BillingService {
  constructor(
    private readonly db: Pool,
    private readonly clock: SimulatedClock,
    private readonly gateway: PaymentGateway,
  ) {}

  async simulate(input: SimulateInput) {
    const processed = await withTransaction(this.db, async (client) => {
      await this.clock.lock(client);
      if (input.days !== undefined) {
        await this.clock.advanceDays(input.days, client);
      } else {
        await this.advanceToNextEvent(client);
      }
      return this.processDueEvents(client);
    });

    return {
      currentDate: await this.clock.today(),
      subscription: processed.subscription,
      invoices: processed.invoices,
    };
  }

  private async advanceToNextEvent(client: PoolClient): Promise<void> {
    const today = await this.clock.today(client);
    const subscription = await new SubscriptionsRepository(client).findOpenByUserId(config.demoUserId, true);
    if (!subscription) {
      return;
    }

    const nextEvent =
      subscription.status === 'past_due' ? subscription.nextRetryAt : subscription.currentPeriodEnd;
    if (nextEvent && nextEvent > today) {
      await this.clock.setToday(nextEvent, client);
    }
  }

  private async processDueEvents(client: PoolClient): Promise<{
    subscription: SubscriptionRecord | null;
    invoices: InvoiceRecord[];
  }> {
    const invoices: InvoiceRecord[] = [];

    for (let step = 0; step < MAX_DUE_EVENT_STEPS; step += 1) {
      const outcome = await this.processOneDueEvent(client);
      if (outcome.invoice) {
        invoices.push(outcome.invoice);
      }
      if (outcome.done) {
        return { subscription: outcome.subscription, invoices };
      }
    }

    throw new Error('Billing simulation did not finish processing due events.');
  }

  private async processOneDueEvent(client: PoolClient) {
    const subscriptions = new SubscriptionsRepository(client);
    const open = await subscriptions.findOpenByUserId(config.demoUserId, true);
    if (!open) {
      return { done: true as const, subscription: null, invoice: null };
    }

    const today = await this.clock.today(client);
    if (open.cancelAtPeriodEnd && today >= open.currentPeriodEnd) {
      const cancelled = await this.cancelSubscription(subscriptions, open, today);
      return { done: true as const, subscription: cancelled, invoice: null };
    }

    if (open.status === 'active' && today >= open.currentPeriodEnd) {
      const result = await this.renew(client, subscriptions, open, today, 0);
      return { done: false as const, ...result };
    }

    if (open.status === 'past_due' && open.nextRetryAt && today >= open.nextRetryAt) {
      const result = await this.renew(client, subscriptions, open, today, open.retryCount + 1);
      return { done: false as const, ...result };
    }

    return { done: true as const, subscription: open, invoice: null };
  }

  private async renew(
    client: PoolClient,
    subscriptions: SubscriptionsRepository,
    subscription: SubscriptionRecord,
    today: string,
    attempt: number,
  ) {
    const plans = new PlansRepository(client);
    const nextPlanId = subscription.pendingPlanId ?? subscription.planId;
    const plan = await plans.getById(nextPlanId);
    if (!plan) {
      throw new Error(`Plan ${nextPlanId} is missing`);
    }

    const paymentMethod = await new PaymentMethodsRepository(client).getById(subscription.paymentMethodId);
    if (!paymentMethod) {
      throw new Error('Payment method is missing');
    }

    const amountCents = planPriceCents(plan, subscription.billingCycle);
    const periodStart = subscription.status === 'past_due'
      ? (subscription.renewalFailedOn ?? subscription.currentPeriodEnd)
      : subscription.currentPeriodEnd;
    const charge = await this.gateway.charge(
      {
        amountCents,
        paymentMethodToken: paymentMethod.gatewayToken,
        idempotencyKey: `renewal:${subscription.id}:${periodStart}:${attempt}`,
      },
      client,
    );

    const eventDate =
      attempt === 0 ? subscription.currentPeriodEnd : (subscription.nextRetryAt ?? today);
    const updatedAt = simulatedTimestamp(today);
    const invoice: InvoiceRecord = {
      id: createId('inv'),
      userId: config.demoUserId,
      subscriptionId: subscription.id,
      type: attempt === 0 ? 'renewal' : 'payment_attempt',
      status: charge.status === 'succeeded' ? 'paid' : 'failed',
      amountCents,
      currency: 'USD',
      description:
        charge.status === 'succeeded'
          ? `${plan.name} ${subscription.billingCycle} ${attempt === 0 ? 'renewal' : 'retry payment'}`
          : `Failed ${plan.name} ${subscription.billingCycle} ${attempt === 0 ? 'renewal' : 'retry payment'}`,
      createdAt: simulatedTimestamp(eventDate),
    };
    await new InvoicesRepository(client).insert(invoice, invoice.description);

    if (charge.status === 'succeeded') {
      const updated: SubscriptionRecord = {
        ...subscription,
        planId: plan.id,
        pendingPlanId: null,
        status: 'active',
        currentPeriodStart: periodStart,
        currentPeriodEnd: addBillingPeriod(periodStart, subscription.billingCycle, subscription.billingAnchorDay),
        retryCount: 0,
        renewalFailedOn: null,
        nextRetryAt: null,
        cancelAtPeriodEnd: false,
        updatedAt,
      };
      if (subscription.status === 'past_due') {
        assertTransition('past_due', 'active');
      }
      await subscriptions.update(updated);
      return { subscription: updated, invoice };
    }

    return this.handleFailedCharge(subscriptions, subscription, today, attempt, invoice, updatedAt);
  }

  private async handleFailedCharge(
    subscriptions: SubscriptionsRepository,
    subscription: SubscriptionRecord,
    today: string,
    attempt: number,
    invoice: InvoiceRecord,
    updatedAt: string,
  ) {
    if (attempt === 0) {
      assertTransition(subscription.status, 'past_due');
      const failedOn = subscription.currentPeriodEnd;
      const updated: SubscriptionRecord = {
        ...subscription,
        status: 'past_due',
        retryCount: 0,
        renewalFailedOn: failedOn,
        nextRetryAt: nextRetryDate(failedOn, 0),
        updatedAt,
      };
      await subscriptions.update(updated);
      return { subscription: updated, invoice };
    }

    const retryCount = attempt;
    if (hasExhaustedRetries(retryCount)) {
      assertTransition(subscription.status, 'cancelled');
      const cancelled: SubscriptionRecord = {
        ...subscription,
        status: 'cancelled',
        retryCount,
        nextRetryAt: null,
        pendingPlanId: null,
        cancelledAt: today,
        updatedAt,
      };
      await subscriptions.update(cancelled);
      return { subscription: cancelled, invoice };
    }

    const failedOn = subscription.renewalFailedOn ?? subscription.currentPeriodEnd;
    const updated: SubscriptionRecord = {
      ...subscription,
      retryCount,
      nextRetryAt: nextRetryDate(failedOn, retryCount),
      updatedAt,
    };
    await subscriptions.update(updated);
    return { subscription: updated, invoice };
  }

  private async cancelSubscription(
    subscriptions: SubscriptionsRepository,
    subscription: SubscriptionRecord,
    today: string,
  ): Promise<SubscriptionRecord> {
    assertTransition(subscription.status, 'cancelled');
    const cancelled: SubscriptionRecord = {
      ...subscription,
      status: 'cancelled',
      cancelAtPeriodEnd: false,
      pendingPlanId: null,
      nextRetryAt: null,
      cancelledAt: today,
      updatedAt: simulatedTimestamp(today),
    };
    await subscriptions.update(cancelled);
    return cancelled;
  }
}
