import type { BillingCycle, CardBrand, GatewayBehavior, InvoiceStatus, InvoiceType, SubscriptionStatus } from '@/types/common.js';

export interface PlanRow {
  id: string;
  name: string;
  monthly_price_cents: number;
  yearly_price_cents: number;
  project_limit: number | null;
  features_json: string;
  rank: number;
  sort_order: number;
}

export interface SubscriptionRow {
  id: string;
  user_id: string;
  plan_id: string;
  billing_cycle: BillingCycle;
  status: SubscriptionStatus;
  current_period_start: string;
  current_period_end: string;
  cancel_at_period_end: boolean;
  pending_plan_id: string | null;
  retry_count: number;
  renewal_failed_on: string | null;
  next_retry_at: string | null;
  payment_method_id: string;
  cancelled_at: string | null;
  billing_anchor_day: number;
  created_at: Date | string;
  updated_at: Date | string;
}

export interface PaymentMethodRow {
  id: string;
  user_id: string;
  gateway_token: string;
  last4: string;
  brand: CardBrand;
  exp_month: number;
  exp_year: number;
  created_at: Date | string;
}

export interface InvoiceRow {
  id: string;
  user_id: string;
  subscription_id: string | null;
  type: InvoiceType;
  status: InvoiceStatus;
  amount_cents: number;
  currency: string;
  description: string;
  created_at: Date | string;
}

export interface IdempotencyRow {
  request_fingerprint: string;
  response_status: number;
  response_body: unknown;
}

export interface StoredTokenRow {
  token: string;
  last4: string;
  brand: string;
  behavior: GatewayBehavior;
  successful_charges: number;
  exp_month: number;
  exp_year: number;
}

export interface StoredChargeRow {
  id: string;
  idempotency_key: string;
  request_fingerprint: string;
  amount_cents: number;
  payment_method_token: string;
  status: 'succeeded' | 'failed';
  failure_reason: string | null;
}
