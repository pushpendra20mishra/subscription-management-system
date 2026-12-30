import { SUBSCRIPTION_STATUSES, type PlanChangeKind, type SubscriptionStatus } from '@/types/common.js';

export { SUBSCRIPTION_STATUSES };
export type { PlanChangeKind, SubscriptionStatus };

const ALLOWED_TRANSITIONS: Record<SubscriptionStatus, readonly SubscriptionStatus[]> = {
  active: ['past_due', 'cancelled'],
  past_due: ['active', 'cancelled'],
  cancelled: [],
};

export function canTransition(from: SubscriptionStatus, to: SubscriptionStatus): boolean {
  return ALLOWED_TRANSITIONS[from].includes(to);
}

export function assertTransition(from: SubscriptionStatus, to: SubscriptionStatus): void {
  if (from === to) {
    return;
  }
  if (!canTransition(from, to)) {
    throw new Error(`Illegal subscription transition: ${from} -> ${to}`);
  }
}

export function isOpenStatus(status: SubscriptionStatus): boolean {
  return status === 'active' || status === 'past_due';
}

export function classifyPlanChange(currentRank: number, nextRank: number): PlanChangeKind {
  if (nextRank === currentRank) return 'same';
  return nextRank > currentRank ? 'upgrade' : 'downgrade';
}
