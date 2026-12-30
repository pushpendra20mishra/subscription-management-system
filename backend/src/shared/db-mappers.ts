import { toIsoDate, toIsoTimestamp } from '@/utils/dates.js';
import type {
  InvoiceRecord,
  PaymentMethodRecord,
  PlanRecord,
  SubscriptionRecord,
} from '@/types/records.js';
import type { InvoiceRow, PaymentMethodRow, PlanRow, SubscriptionRow } from '@/types/rows.js';

export function mapPlan(row: PlanRow): PlanRecord {
  return {
    id: row.id,
    name: row.name,
    monthlyPriceCents: row.monthly_price_cents,
    yearlyPriceCents: row.yearly_price_cents,
    projectLimit: row.project_limit,
    features: JSON.parse(row.features_json) as string[],
    rank: row.rank,
    sortOrder: row.sort_order,
  };
}

export function mapSubscription(row: SubscriptionRow): SubscriptionRecord {
  return {
    id: row.id,
    userId: row.user_id,
    planId: row.plan_id,
    billingCycle: row.billing_cycle,
    status: row.status,
    currentPeriodStart: toIsoDate(row.current_period_start),
    currentPeriodEnd: toIsoDate(row.current_period_end),
    cancelAtPeriodEnd: row.cancel_at_period_end,
    pendingPlanId: row.pending_plan_id,
    retryCount: row.retry_count,
    renewalFailedOn: row.renewal_failed_on ? toIsoDate(row.renewal_failed_on) : null,
    nextRetryAt: row.next_retry_at ? toIsoDate(row.next_retry_at) : null,
    paymentMethodId: row.payment_method_id,
    cancelledAt: row.cancelled_at ? toIsoDate(row.cancelled_at) : null,
    billingAnchorDay: row.billing_anchor_day,
    createdAt: toIsoTimestamp(row.created_at),
    updatedAt: toIsoTimestamp(row.updated_at),
  };
}

export function mapPaymentMethod(row: PaymentMethodRow): PaymentMethodRecord {
  return {
    id: row.id,
    userId: row.user_id,
    gatewayToken: row.gateway_token,
    last4: row.last4,
    brand: row.brand,
    expMonth: row.exp_month,
    expYear: row.exp_year,
    createdAt: toIsoTimestamp(row.created_at),
  };
}

export function mapInvoice(row: InvoiceRow): InvoiceRecord {
  return {
    id: row.id,
    userId: row.user_id,
    subscriptionId: row.subscription_id,
    type: row.type,
    status: row.status,
    amountCents: row.amount_cents,
    currency: row.currency,
    description: row.description,
    createdAt: toIsoTimestamp(row.created_at),
  };
}
