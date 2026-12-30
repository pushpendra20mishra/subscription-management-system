import { Button, Card } from '@/components/common';
import type { BillingSimulationCardProps } from '@/types/billing-ui';

export function BillingSimulationCard({
  busy,
  onSimulateNext,
  onAdvanceDays,
}: BillingSimulationCardProps) {
  return (
    <Card title="Billing simulation">
      <p className="muted">Advance the billing date or run the next due event.</p>
      <div className="action-row">
        <Button disabled={busy} onClick={onSimulateNext}>
          Run next billing event
        </Button>
        <Button variant="secondary" disabled={busy} onClick={onAdvanceDays}>
          Advance 15 days
        </Button>
      </div>
    </Card>
  );
}
