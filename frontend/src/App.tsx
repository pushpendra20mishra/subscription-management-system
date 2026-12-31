import { useEffect, useState } from 'react';
import { Toaster } from 'react-hot-toast';
import { Card } from '@/components/common';
import { PageHeader } from '@/components/layout/PageHeader';
import { PageTabs } from '@/components/layout/PageTabs';
import { BillingSimulationCard } from '@/features/billing/BillingSimulationCard';
import { CancelSubscriptionCard } from '@/features/billing/CancelSubscriptionCard';
import { CheckoutPanel } from '@/features/billing/CheckoutPanel';
import { ConfirmActionModal } from '@/features/billing/ConfirmActionModal';
import { CurrentSubscriptionCard } from '@/features/billing/CurrentSubscriptionCard';
import { InvoiceHistory } from '@/features/billing/InvoiceHistory';
import { PaymentMethodCard } from '@/features/billing/PaymentMethodCard';
import { PlanCatalog } from '@/features/billing/PlanCatalog';
import { UpdatePaymentModal } from '@/features/billing/UpdatePaymentModal';
import { findPlanById, isUpgrade } from '@/helpers/billing';
import { useBillingDashboard } from '@/hooks/useBillingDashboard';
import type { CancelMode } from '@/types';
import type { PageTab } from '@/types/components';
import { formatDate, formatUsd, planPriceCents } from '@/utils/format';

type ConfirmRequest =
  | { kind: 'plan'; planId: string }
  | { kind: 'cancel'; mode: CancelMode }
  | { kind: 'simulate-next' }
  | { kind: 'simulate-days' }
  | { kind: 'subscribe' };

export function App() {
  const billing = useBillingDashboard();
  const [tab, setTab] = useState<PageTab>('plans');
  const [ready, setReady] = useState(false);
  const [confirm, setConfirm] = useState<ConfirmRequest | null>(null);

  useEffect(() => {
    if (billing.loading || ready) {
      return;
    }
    setTab(billing.subscription ? 'subscription' : 'plans');
    setReady(true);
  }, [billing.loading, billing.subscription, ready]);

  function closeConfirm() {
    if (!billing.busy) {
      setConfirm(null);
    }
  }

  function openPlanConfirm(planId: string) {
    billing.setSelectedPlanId(planId);
    setConfirm({ kind: 'plan', planId });
  }

  async function handleConfirm() {
    if (!confirm) {
      return;
    }

    if (confirm.kind === 'plan') {
      const ok = await billing.changePlan(confirm.planId);
      if (ok) {
        setConfirm(null);
      }
      return;
    }

    if (confirm.kind === 'simulate-next') {
      const ok = await billing.simulate();
      if (ok) {
        setConfirm(null);
      }
      return;
    }

    if (confirm.kind === 'simulate-days') {
      const ok = await billing.simulate(15);
      if (ok) {
        setConfirm(null);
      }
      return;
    }

    if (confirm.kind === 'subscribe') {
      const ok = await billing.subscribe();
      if (ok) {
        setConfirm(null);
        setTab('subscription');
      }
      return;
    }

    const ok = await billing.cancel(confirm.mode);
    if (ok) {
      setConfirm(null);
      if (confirm.mode === 'immediate') {
        setTab('plans');
      }
    }
  }

  const confirmPlan = confirm?.kind === 'plan' ? findPlanById(billing.plans, confirm.planId) : null;
  const confirmUpgrade = isUpgrade(confirmPlan, billing.currentPlan);
  const upgradePreviewReady =
    !confirmUpgrade ||
    (billing.preview?.kind === 'upgrade' &&
      confirm?.kind === 'plan' &&
      billing.preview.nextPlanId === confirm.planId);

  let confirmTitle = 'Confirm action';
  let confirmMessage = '';
  let confirmLabel = 'Confirm';
  let confirmVariant: 'primary' | 'danger' = 'primary';

  if (confirm?.kind === 'plan' && confirmPlan && billing.currentPlan && billing.subscription) {
    const periodEnd = formatDate(billing.subscription.currentPeriodEnd);
    if (confirmUpgrade) {
      confirmTitle = 'Confirm upgrade';
      confirmLabel = 'Confirm upgrade';
      confirmMessage = billing.previewError
        ? billing.previewError
        : upgradePreviewReady
          ? `Switch from ${billing.currentPlan.name} to ${confirmPlan.name} now. You will be charged ${formatUsd(billing.preview?.amountDueCents ?? 0)} for the rest of this billing period. The period still ends on ${periodEnd}.`
          : 'Loading the upgrade charge...';
    } else {
      confirmTitle = 'Confirm downgrade';
      confirmLabel = 'Confirm downgrade';
      confirmMessage = `Switch from ${billing.currentPlan.name} to ${confirmPlan.name} at the next renewal on ${periodEnd}. You keep ${billing.currentPlan.name} until then. No refund is issued.`;
    }
  }

  if (confirm?.kind === 'cancel' && billing.subscription) {
    const periodEnd = formatDate(billing.subscription.currentPeriodEnd);
    confirmVariant = 'danger';
    if (confirm.mode === 'immediate') {
      confirmTitle = 'Cancel immediately';
      confirmLabel = 'Cancel immediately';
      confirmMessage =
        billing.subscription.status === 'past_due'
          ? 'Cancel this past-due subscription now? Access ends immediately and retries will stop. No refund is issued.'
          : 'Cancel this subscription now? Access ends immediately. No refund is issued.';
    } else {
      confirmTitle = 'Cancel at period end';
      confirmLabel = 'Schedule cancellation';
      confirmMessage = `Keep access until ${periodEnd}, then cancel. No further charge is made at period end.`;
    }
  }

  if (confirm?.kind === 'simulate-next' && billing.subscription) {
    const nextDate = formatDate(
      billing.subscription.status === 'past_due' && billing.subscription.nextRetryAt
        ? billing.subscription.nextRetryAt
        : billing.subscription.currentPeriodEnd,
    );
    confirmTitle = 'Run next billing event';
    confirmLabel = 'Run next billing event';
    if (billing.subscription.status === 'past_due') {
      confirmMessage = `Jump to ${nextDate} and retry the failed payment?`;
    } else if (billing.subscription.cancelAtPeriodEnd) {
      confirmMessage = `Jump to ${nextDate} and cancel this subscription at period end? No renewal charge is made.`;
    } else {
      confirmMessage = `Jump to ${nextDate} and process the next billing event? A renewal charge may be made.`;
    }
  }

  if (confirm?.kind === 'simulate-days') {
    confirmTitle = 'Advance 15 days';
    confirmLabel = 'Advance 15 days';
    confirmMessage = billing.subscription
      ? 'Move the billing date forward 15 days and process any renewal, retry, or cancellation that becomes due.'
      : 'Move the billing date forward 15 days. No subscription is active, so no payment will be charged.';
  }

  if (confirm?.kind === 'subscribe' && billing.selectedPlan) {
    const amountCents = planPriceCents(billing.selectedPlan, billing.cycle);
    confirmTitle = 'Confirm payment';
    confirmLabel = `Pay ${formatUsd(amountCents)}`;
    confirmMessage = `Subscribe to ${billing.selectedPlan.name} ${billing.cycle}? You will be charged ${formatUsd(amountCents)} now.`;
  }

  return (
    <main className="page">
      <Toaster position="top-right" toastOptions={{ duration: 5000 }} />
      <PageHeader currentDate={billing.currentDate} />

      {billing.loading || !ready ? <p className="muted">Loading...</p> : null}

      {!billing.loading && ready ? <PageTabs value={tab} onChange={setTab} /> : null}

      {!billing.loading && ready && tab === 'subscription' ? (
        <section className="tab-panel" role="tabpanel" id="panel-subscription" aria-labelledby="tab-subscription">
          {billing.subscription ? (
            <>
              <CurrentSubscriptionCard
                subscription={billing.subscription}
                plan={billing.currentPlan}
                pendingPlan={findPlanById(billing.plans, billing.subscription.pendingPlanId)}
                paymentMethod={billing.paymentMethod}
              />
              {billing.paymentMethod ? (
                <PaymentMethodCard
                  paymentMethod={billing.paymentMethod}
                  busy={billing.busy}
                  onUpdate={billing.openPaymentModal}
                />
              ) : null}
              <CancelSubscriptionCard
                subscription={billing.subscription}
                busy={billing.busy}
                onCancel={(mode) => setConfirm({ kind: 'cancel', mode })}
              />
            </>
          ) : (
            <Card title="Current subscription">
              <p className="muted">No subscription yet. Open the Plans tab to subscribe.</p>
            </Card>
          )}
        </section>
      ) : null}

      {!billing.loading && ready && tab === 'plans' ? (
        <section className="tab-panel" role="tabpanel" id="panel-plans" aria-labelledby="tab-plans">
          <PlanCatalog
            plans={billing.plans}
            cycle={billing.cycle}
            selectedPlanId={billing.selectedPlanId}
            subscription={billing.subscription}
            currentPlan={billing.currentPlan}
            preview={billing.preview}
            busy={billing.busy}
            planChangeBlocked={billing.planChangeBlocked}
            onCycleChange={billing.setCycle}
            onSelectPlan={billing.setSelectedPlanId}
            onPlanAction={openPlanConfirm}
          />
          {!billing.subscription ? (
            <CheckoutPanel
              selectedPlan={billing.selectedPlan}
              cycleLabel={billing.cycle}
              cardForm={billing.cardForm}
              busy={billing.busy}
              onCardChange={billing.setCardForm}
              onSubmit={() => {
                if (billing.selectedPlan) {
                  setConfirm({ kind: 'subscribe' });
                }
              }}
            />
          ) : null}
        </section>
      ) : null}

      {!billing.loading && ready && tab === 'invoices' ? (
        <section className="tab-panel" role="tabpanel" id="panel-invoices" aria-labelledby="tab-invoices">
          <InvoiceHistory invoices={billing.invoices} />
        </section>
      ) : null}

      {!billing.loading && ready && tab === 'simulation' ? (
        <section className="tab-panel" role="tabpanel" id="panel-simulation" aria-labelledby="tab-simulation">
          <BillingSimulationCard
            busy={billing.busy}
            hasSubscription={Boolean(billing.subscription)}
            onSimulateNext={() => setConfirm({ kind: 'simulate-next' })}
            onAdvanceDays={() => setConfirm({ kind: 'simulate-days' })}
          />
        </section>
      ) : null}

      <UpdatePaymentModal
        open={billing.paymentModalOpen}
        cardForm={billing.cardForm}
        paymentMethod={billing.paymentMethod}
        busy={billing.busy}
        onCardChange={billing.setCardForm}
        onClose={() => billing.setPaymentModalOpen(false)}
        onSave={() => void billing.updateCard()}
      />

      <ConfirmActionModal
        open={Boolean(confirm)}
        title={confirmTitle}
        message={confirmMessage}
        confirmLabel={confirmLabel}
        confirmVariant={confirmVariant}
        busy={billing.busy}
        confirmDisabled={!upgradePreviewReady}
        onClose={closeConfirm}
        onConfirm={() => void handleConfirm()}
      />
    </main>
  );
}
