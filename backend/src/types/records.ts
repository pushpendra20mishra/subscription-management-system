import type { BillingCycle, CardBrand, InvoiceStatus, InvoiceType, SubscriptionStatus } from '@/types/common.js';

export interface PlanRecord {
  id: string;
  name: string;
  monthlyPriceCents: number;
  yearlyPriceCents: number;
  projectLimit: number | null;
  features: string[];
  rank: number;
  sortOrder: number;
}

export interface PaymentMethodRecord {
  id: string;
  userId: string;
  gatewayToken: string;
  last4: string;
  brand: CardBrand;
  expMonth: number;
  expYear: number;
  createdAt: string;
}

export interface PublicPaymentMethod {
  id: string;
  last4: string;
  brand: CardBrand;
  expMonth: number;
  expYear: number;
  createdAt: string;
}

export interface SubscriptionRecord {
  id: string;
  userId: string;
  planId: string;
  billingCycle: BillingCycle;
  status: SubscriptionStatus;
  currentPeriodStart: string;
  currentPeriodEnd: string;
  cancelAtPeriodEnd: boolean;
  pendingPlanId: string | null;
  retryCount: number;
  renewalFailedOn: string | null;
  nextRetryAt: string | null;
  paymentMethodId: string;
  cancelledAt: string | null;
  billingAnchorDay: number;
  createdAt: string;
  updatedAt: string;
}

export interface InvoiceRecord {
  id: string;
  userId: string;
  subscriptionId: string | null;
  type: InvoiceType;
  status: InvoiceStatus;
  amountCents: number;
  currency: string;
  description: string;
  createdAt: string;
}

export interface InvoiceLineItem {
  description: string;
  amountCents: number;
}

export interface CardInput {
  number: string;
  expMonth: number;
  expYear: number;
  cvv: string;
}
