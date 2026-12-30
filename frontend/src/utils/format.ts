import type { BillingCycle, CardBrand, Plan } from '@/types/billing';

export function formatUsd(cents: number): string {
  return `$${(cents / 100).toFixed(2)}`;
}

export function formatDate(value: string): string {
  const datePart = value.slice(0, 10);
  const [year, month, day] = datePart.split('-').map(Number);
  if (!year || !month || !day) {
    return value;
  }

  return new Date(Date.UTC(year, month - 1, day)).toLocaleDateString('en-US', {
    month: 'short',
    day: '2-digit',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

export function formatCyclePrice(cents: number, cycle: BillingCycle): string {
  return `${formatUsd(cents)}/${cycle === 'monthly' ? 'mo' : 'yr'}`;
}

export function formatBrand(brand: CardBrand | string): string {
  if (!brand) return 'Card';
  return brand.charAt(0).toUpperCase() + brand.slice(1);
}

export function planPriceCents(plan: Pick<Plan, 'monthlyPriceCents' | 'yearlyPriceCents'>, cycle: BillingCycle): number {
  return cycle === 'monthly' ? plan.monthlyPriceCents : plan.yearlyPriceCents;
}
