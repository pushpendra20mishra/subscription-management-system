export type BillingCycle = 'monthly' | 'yearly';
export type SubscriptionStatus = 'active' | 'past_due' | 'cancelled';
export type InvoiceStatus = 'paid' | 'failed';
export type CardBrand = 'visa' | 'mastercard' | 'amex' | 'unknown';
export type PlanChangeKind = 'upgrade' | 'downgrade' | 'same';
export type CancelMode = 'immediate' | 'period_end';

export interface Plan {
  id: string;
  name: string;
  monthlyPriceCents: number;
  yearlyPriceCents: number;
  features: string[];
  rank: number;
}

export interface Subscription {
  id: string;
  planId: string;
  pendingPlanId: string | null;
  billingCycle: BillingCycle;
  status: SubscriptionStatus;
  currentPeriodEnd: string;
  cancelAtPeriodEnd: boolean;
  nextRetryAt: string | null;
}

export interface PaymentMethod {
  last4: string;
  brand: CardBrand;
  expMonth: number;
  expYear: number;
}

export interface Invoice {
  id: string;
  amountCents: number;
  status: InvoiceStatus;
  description: string;
  createdAt: string;
}

export interface PlanPreview {
  kind: PlanChangeKind;
  nextPlanId: string;
  amountDueCents: number;
}

export interface CardInput {
  number: string;
  expMonth: number;
  expYear: number;
  cvv: string;
}

export interface CardFormState {
  number: string;
  expiry: string;
  cvv: string;
}
