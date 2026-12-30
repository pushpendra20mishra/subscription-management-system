import type { Invoice, PaymentMethod, Plan, Subscription } from '@/types/billing';

export interface ApiErrorBody {
  error?: {
    message?: string;
  };
}

export interface PlansResponse {
  plans: Plan[];
}

export interface CurrentSubscriptionResponse {
  subscription: Subscription | null;
  paymentMethod: PaymentMethod | null;
}

export interface InvoicesResponse {
  invoices: Invoice[];
}

export interface ClockResponse {
  currentDate: string;
}

export interface DashboardSnapshot {
  plans: Plan[];
  currentDate: string;
  subscription: Subscription | null;
  paymentMethod: PaymentMethod | null;
  invoices: Invoice[];
}
