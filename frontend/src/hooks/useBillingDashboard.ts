import { useCallback, useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { apiRequest, jsonHeaders } from '@/helpers/api';
import { apiPaths } from '@/helpers/api-paths';
import { findPlanById, isPlanChangeBlocked } from '@/helpers/billing';
import { invalidateDashboardSnapshot, loadDashboardSnapshot } from '@/helpers/dashboard';
import type { DashboardSnapshot } from '@/helpers/dashboard';
import type {
  BillingCycle,
  CancelMode,
  CardFormState,
  Invoice,
  PaymentMethod,
  Plan,
  PlanPreview,
  Subscription,
} from '@/types';
import { DEFAULT_CARD_FORM, cardFormForPaymentUpdate, parseCardForm } from '@/utils/card';

function errorMessage(caught: unknown, fallback: string): string {
  return caught instanceof Error ? caught.message : fallback;
}

export function useBillingDashboard() {
  const [plans, setPlans] = useState<Plan[]>([]);
  const [currentDate, setCurrentDate] = useState('');
  const [cycle, setCycle] = useState<BillingCycle>('monthly');
  const [selectedPlanId, setSelectedPlanId] = useState('plan_basic');
  const [cardForm, setCardForm] = useState<CardFormState>(DEFAULT_CARD_FORM);
  const [subscription, setSubscription] = useState<Subscription | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod | null>(null);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [preview, setPreview] = useState<PlanPreview | null>(null);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [paymentModalOpen, setPaymentModalOpen] = useState(false);

  const selectedPlan = useMemo(() => findPlanById(plans, selectedPlanId), [plans, selectedPlanId]);
  const currentPlan = useMemo(
    () => findPlanById(plans, subscription?.planId),
    [plans, subscription],
  );
  const activeCycle = subscription?.billingCycle ?? cycle;
  const planChangeBlocked = isPlanChangeBlocked(subscription);

  const applySnapshot = useCallback((snapshot: DashboardSnapshot) => {
    setPlans(snapshot.plans);
    setSubscription(snapshot.subscription);
    setPaymentMethod(snapshot.paymentMethod);
    setInvoices(snapshot.invoices);
    setCurrentDate(snapshot.currentDate);

    if (snapshot.subscription) {
      setCycle(snapshot.subscription.billingCycle);
    }
  }, []);

  const refreshAccount = useCallback(async () => {
    invalidateDashboardSnapshot();
    applySnapshot(await loadDashboardSnapshot());
  }, [applySnapshot]);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        const snapshot = await loadDashboardSnapshot();
        if (!cancelled) {
          applySnapshot(snapshot);
        }
      } catch (caught) {
        if (!cancelled) {
          toast.error(errorMessage(caught, 'Unable to load billing details.'));
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [applySnapshot]);

  useEffect(() => {
    let cancelled = false;

    async function loadPreview() {
      if (!subscription || selectedPlanId === subscription.planId || planChangeBlocked) {
        setPreview(null);
        return;
      }

      try {
        const nextPreview = await apiRequest<PlanPreview>(
          apiPaths.preview(subscription.id, selectedPlanId),
        );
        if (!cancelled) {
          setPreview(nextPreview);
        }
      } catch (caught) {
        if (!cancelled) {
          setPreview(null);
          toast.error(errorMessage(caught, 'Unable to preview the plan change.'));
        }
      }
    }

    void loadPreview();
    return () => {
      cancelled = true;
    };
  }, [planChangeBlocked, selectedPlanId, subscription]);

  async function runAction(action: () => Promise<void>, successMessage: string) {
    setBusy(true);
    try {
      await action();
      toast.success(successMessage);
      try {
        await refreshAccount();
      } catch (caught) {
        toast.error(errorMessage(caught, 'Unable to refresh billing details.'));
      }
      return true;
    } catch (caught) {
      toast.error(errorMessage(caught, 'Request failed.'));
      try {
        await refreshAccount();
      } catch (refreshError) {
        toast.error(errorMessage(refreshError, 'Unable to refresh billing details.'));
      }
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function subscribe() {
    return runAction(async () => {
      await apiRequest(apiPaths.subscribe, {
        method: 'POST',
        headers: jsonHeaders(crypto.randomUUID()),
        body: JSON.stringify({
          planId: selectedPlanId,
          billingCycle: cycle,
          card: parseCardForm(cardForm),
        }),
      });
    }, 'Subscription is active.');
  }

  async function changePlan(planId = selectedPlanId) {
    if (!subscription) return false;
    const targetPlan = findPlanById(plans, planId);
    const isDowngrade = Boolean(currentPlan && targetPlan && targetPlan.rank < currentPlan.rank);

    return runAction(async () => {
      await apiRequest(apiPaths.changePlan(subscription.id), {
        method: 'POST',
        headers: jsonHeaders(crypto.randomUUID()),
        body: JSON.stringify({ planId }),
      });
    }, isDowngrade ? 'Downgrade scheduled for period end.' : 'Plan updated.');
  }

  async function cancel(mode: CancelMode) {
    if (!subscription) return false;
    return runAction(async () => {
      await apiRequest(apiPaths.cancel(subscription.id), {
        method: 'POST',
        headers: jsonHeaders(),
        body: JSON.stringify({ mode }),
      });
    }, mode === 'immediate' ? 'Subscription cancelled.' : 'Cancellation scheduled for period end.');
  }

  async function updateCard() {
    await runAction(async () => {
      await apiRequest(apiPaths.paymentMethod, {
        method: 'PUT',
        headers: jsonHeaders(),
        body: JSON.stringify({ card: parseCardForm(cardForm) }),
      });
      setPaymentModalOpen(false);
    }, 'Payment method updated.');
  }

  async function simulate(days?: number) {
    await runAction(async () => {
      await apiRequest(apiPaths.simulate, {
        method: 'POST',
        headers: jsonHeaders(),
        body: JSON.stringify(days === undefined ? {} : { days }),
      });
    }, days === undefined ? 'Next billing event completed.' : `Advanced ${days} days.`);
  }

  function openPaymentModal() {
    setCardForm(cardFormForPaymentUpdate(cardForm, paymentMethod));
    setPaymentModalOpen(true);
  }

  return {
    plans,
    currentDate,
    cycle: activeCycle,
    selectedPlanId,
    selectedPlan,
    currentPlan,
    cardForm,
    subscription,
    paymentMethod,
    invoices,
    preview,
    busy,
    loading,
    paymentModalOpen,
    planChangeBlocked,
    setCycle,
    setSelectedPlanId,
    setCardForm,
    setPaymentModalOpen,
    openPaymentModal,
    subscribe,
    changePlan,
    cancel,
    updateCard,
    simulate,
  };
}
