import { FormEvent } from 'react';
import { Button, Card } from '@/components/common';
import { CardForm } from '@/features/billing/CardForm';
import type { CheckoutPanelProps } from '@/types/billing-ui';

export function CheckoutPanel({
  selectedPlan,
  cycleLabel,
  cardForm,
  busy,
  onCardChange,
  onSubmit,
}: CheckoutPanelProps) {
  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    onSubmit();
  }

  return (
    <Card title="Checkout">
      <p className="muted">
        {selectedPlan ? `${selectedPlan.name} · ${cycleLabel}` : 'Select a plan to continue.'}
      </p>
      <p className="hint">
        Success card: 4242 4242 4242 4242. Decline card: 4000 0000 0000 0002. Retry card: 4000 0000 0000 0341.
      </p>
      <form onSubmit={handleSubmit}>
        <CardForm value={cardForm} disabled={busy} onChange={onCardChange} />
        <div className="checkout-actions">
          <Button type="submit" disabled={busy || !selectedPlan}>
            Pay and subscribe
          </Button>
        </div>
      </form>
    </Card>
  );
}
