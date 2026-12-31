import type { BadgeTone } from '@/types/components';
import type { InvoiceStatus, Plan, Subscription, SubscriptionStatus } from '@/types/billing';

export function isPlanChangeBlocked(subscription: Subscription | null): boolean {
  return subscription?.status === 'past_due' || Boolean(subscription?.cancelAtPeriodEnd);
}

export function findPlanById(plans: Plan[], planId: string | null | undefined): Plan | null {
  if (!planId) {
    return null;
  }
  return plans.find((plan) => plan.id === planId) ?? null;
}

export function subscriptionStatusTone(status: SubscriptionStatus): BadgeTone {
  return status === 'past_due' ? 'danger' : 'success';
}

export function subscriptionStatusLabel(status: SubscriptionStatus): string {
  return status === 'past_due' ? 'Past due' : 'Active';
}

export function invoiceStatusLabel(status: InvoiceStatus): string {
  return status === 'paid' ? 'Paid' : 'Failed';
}

export function nextBillingMetric(subscription: Subscription): { label: string; date: string } {
  if (subscription.status === 'past_due' && subscription.nextRetryAt) {
    return { label: 'Next retry date', date: subscription.nextRetryAt };
  }
  if (subscription.cancelAtPeriodEnd) {
    return { label: 'Access until', date: subscription.currentPeriodEnd };
  }
  return { label: 'Next billing date', date: subscription.currentPeriodEnd };
}

export function isUpgrade(target: Plan | null, current: Plan | null): boolean {
  return Boolean(target && current && target.rank > current.rank);
}

export function planActionLabel(
  plan: Plan,
  subscription: Subscription | null,
  currentPlan: Plan | null,
  selectedPlanId: string,
): string {
  if (!subscription) {
    return plan.id === selectedPlanId ? 'Selected' : 'Select plan';
  }
  if (plan.id === subscription.planId) {
    return 'Current plan';
  }
  if (currentPlan && plan.rank > currentPlan.rank) {
    return 'Upgrade plan';
  }
  return 'Downgrade plan';
}
