import { config } from '@/config.js';
import { calculateProration } from '@/domain/proration.js';
import { classifyPlanChange } from '@/domain/subscription-state.js';
import { conflict, notFound } from '@/shared/errors.js';
import type { PlanChangePreview } from '@/types/requests.js';
import type { PlanRecord, SubscriptionRecord } from '@/types/records.js';
import { planPriceCents } from '@/utils/money.js';

export function assertOwnedOpenSubscription(
  subscription: SubscriptionRecord | null,
  subscriptionId: string,
): asserts subscription is SubscriptionRecord {
  if (!subscription || subscription.userId !== config.demoUserId) {
    throw notFound('SUBSCRIPTION_NOT_FOUND', 'Subscription was not found.');
  }
  if (subscription.status === 'cancelled') {
    throw conflict('SUBSCRIPTION_CANCELLED', 'The subscription is already cancelled.');
  }
}

export function assertPlanChangeAllowed(subscription: SubscriptionRecord): void {
  if (subscription.status === 'past_due') {
    throw conflict('PLAN_CHANGE_BLOCKED', 'Plan changes are blocked while the subscription is past due.');
  }
  if (subscription.cancelAtPeriodEnd) {
    throw conflict('CANCEL_SCHEDULED', 'Plan changes are blocked after cancellation is scheduled.');
  }
}

export function buildPlanChangePreview(
  subscription: SubscriptionRecord,
  currentPlan: PlanRecord,
  nextPlan: PlanRecord,
  today: string,
): PlanChangePreview {
  const kind = classifyPlanChange(currentPlan.rank, nextPlan.rank);
  if (kind === 'upgrade') {
    const proration = calculateProration({
      oldPriceCents: planPriceCents(currentPlan, subscription.billingCycle),
      newPriceCents: planPriceCents(nextPlan, subscription.billingCycle),
      periodStart: subscription.currentPeriodStart,
      periodEnd: subscription.currentPeriodEnd,
      asOf: today,
    });
    return {
      kind,
      effective: 'immediate',
      currentPlanId: currentPlan.id,
      nextPlanId: nextPlan.id,
      amountDueCents: Math.max(0, proration.netCents),
      proration,
    };
  }

  return {
    kind,
    effective: kind === 'downgrade' ? 'period_end' : 'immediate',
    currentPlanId: currentPlan.id,
    nextPlanId: nextPlan.id,
    amountDueCents: 0,
    proration: null,
  };
}
