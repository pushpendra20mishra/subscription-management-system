import { describe, expect, it } from 'vitest';
import { nextBillingMetric } from '@/helpers/billing';
import type { Subscription } from '@/types/billing';

const active: Subscription = {
  id: 'sub_1',
  planId: 'plan_basic',
  pendingPlanId: null,
  billingCycle: 'monthly',
  status: 'active',
  currentPeriodEnd: '2026-02-01',
  cancelAtPeriodEnd: false,
  nextRetryAt: null,
};

describe('nextBillingMetric', () => {
  it('shows the period end for an active subscription', () => {
    expect(nextBillingMetric(active)).toEqual({
      label: 'Next billing date',
      date: '2026-02-01',
    });
  });

  it('shows the retry date while the subscription is past due', () => {
    expect(
      nextBillingMetric({
        ...active,
        status: 'past_due',
        nextRetryAt: '2026-02-02',
      }),
    ).toEqual({
      label: 'Next retry date',
      date: '2026-02-02',
    });
  });

  it('shows the access end date after cancel at period end is scheduled', () => {
    expect(
      nextBillingMetric({
        ...active,
        cancelAtPeriodEnd: true,
      }),
    ).toEqual({
      label: 'Access until',
      date: '2026-02-01',
    });
  });
});
