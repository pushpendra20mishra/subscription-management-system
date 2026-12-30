import type { BillingCycle, IsoDate, PlanChangeKind } from '@/types/common.js';
import type {
  CardInput,
  InvoiceRecord,
  PlanRecord,
  PublicPaymentMethod,
  SubscriptionRecord,
} from '@/types/records.js';

export interface Clock {
  today(): Promise<IsoDate>;
}

export interface SubscribeInput {
  planId: string;
  billingCycle: BillingCycle;
  card: CardInput;
  idempotencyKey: string;
}

export interface SubscribeResult {
  subscription: SubscriptionRecord;
  invoice: InvoiceRecord;
  paymentMethod: PublicPaymentMethod;
  plan: PlanRecord;
}

export interface SimulateInput {
  days?: number | undefined;
}

export interface ProrationInput {
  oldPriceCents: number;
  newPriceCents: number;
  periodStart: IsoDate;
  periodEnd: IsoDate;
  asOf: IsoDate;
}

export interface ProrationResult {
  totalDays: number;
  remainingDays: number;
  unusedCreditCents: number;
  remainingChargeCents: number;
  netCents: number;
}

export interface PlanChangePreview {
  kind: PlanChangeKind;
  effective: 'immediate' | 'period_end';
  currentPlanId: string;
  nextPlanId: string;
  amountDueCents: number;
  proration: ProrationResult | null;
}

export interface ServiceResult {
  status: number;
  body: unknown;
}
