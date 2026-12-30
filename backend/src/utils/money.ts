import type { BillingCycle } from '@/types/common.js';
import type { PlanRecord } from '@/types/records.js';

export function planPriceCents(plan: PlanRecord, cycle: BillingCycle): number {
  return cycle === 'monthly' ? plan.monthlyPriceCents : plan.yearlyPriceCents;
}

export function roundToNearestCent(value: number): number {
  return Math.round(value);
}

export function formatUsd(cents: number): string {
  const sign = cents < 0 ? '-' : '';
  const absolute = Math.abs(cents);
  const dollars = Math.floor(absolute / 100);
  const remainder = String(absolute % 100).padStart(2, '0');
  return `${sign}$${dollars}.${remainder}`;
}
