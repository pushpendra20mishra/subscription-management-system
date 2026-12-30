import { apiRequest } from '@/helpers/api';
import { apiPaths } from '@/helpers/api-paths';
import type {
  ClockResponse,
  CurrentSubscriptionResponse,
  DashboardSnapshot,
  InvoicesResponse,
  PlansResponse,
} from '@/types/api';

export type { DashboardSnapshot };

let snapshotPromise: Promise<DashboardSnapshot> | null = null;

async function fetchDashboardSnapshot(): Promise<DashboardSnapshot> {
  const [plansBody, currentBody, invoiceBody, clockBody] = await Promise.all([
    apiRequest<PlansResponse>(apiPaths.plans),
    apiRequest<CurrentSubscriptionResponse>(apiPaths.currentSubscription),
    apiRequest<InvoicesResponse>(apiPaths.invoices),
    apiRequest<ClockResponse>(apiPaths.clock),
  ]);

  return {
    plans: plansBody.plans,
    currentDate: clockBody.currentDate,
    subscription: currentBody.subscription,
    paymentMethod: currentBody.paymentMethod,
    invoices: invoiceBody.invoices,
  };
}

export function loadDashboardSnapshot(): Promise<DashboardSnapshot> {
  if (!snapshotPromise) {
    snapshotPromise = fetchDashboardSnapshot().catch((error: unknown) => {
      snapshotPromise = null;
      throw error;
    });
  }

  return snapshotPromise;
}

export function invalidateDashboardSnapshot(): void {
  snapshotPromise = null;
}
