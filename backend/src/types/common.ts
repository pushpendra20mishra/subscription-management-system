import type { Pool, PoolClient } from 'pg';

export type IsoDate = string;
export type BillingCycle = 'monthly' | 'yearly';
export type CardBrand = 'visa' | 'mastercard' | 'amex' | 'unknown';
export type GatewayBehavior = 'success' | 'always_fail' | 'fail_after_first';
export type InvoiceType = 'subscription_create' | 'renewal' | 'proration' | 'payment_attempt';
export type InvoiceStatus = 'paid' | 'failed';
export type PlanChangeKind = 'upgrade' | 'downgrade' | 'same';
export type CancelMode = 'immediate' | 'period_end';
export type Queryable = Pool | PoolClient;

export const SUBSCRIPTION_STATUSES = ['active', 'past_due', 'cancelled'] as const;
export type SubscriptionStatus = (typeof SUBSCRIPTION_STATUSES)[number];
