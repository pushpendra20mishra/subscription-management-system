import { Button, Card } from '@/components/common';
import type { BillingSimulationCardProps } from '@/types/billing-ui';

export function BillingSimulationCard({
  busy,
  hasSubscription,
  onSimulateNext,
  onAdvanceDays,
}: BillingSimulationCardProps) {
  return (
    <Card title="Billing simulation">
      <p className="muted">Advance the billing date or run the next due event.</p>
      {!hasSubscription ? (
        <p className="notice">Subscribe first to run the next billing event.</p>
      ) : null}
      <div className="action-row">
        <Button disabled={busy || !hasSubscription} onClick={onSimulateNext}>
          Run next billing event
        </Button>
        <Button variant="secondary" disabled={busy} onClick={onAdvanceDays}>
          Advance 15 days
        </Button>
      </div>
    </Card>
  );
}
