import { Button, Card } from '@/components/common';
import type { CancelSubscriptionCardProps } from '@/types/billing-ui';
import { formatDate } from '@/utils/format';

export function CancelSubscriptionCard({ subscription, busy, onCancel }: CancelSubscriptionCardProps) {
  return (
    <Card title="Cancel subscription" className="cancel-card" id="cancel-subscription">
      <p className="muted">
        {subscription.status === 'past_due'
          ? 'This past-due subscription will cancel immediately and retries will stop.'
          : 'Cancel at period end to keep access until the current cycle finishes.'}
      </p>
      {subscription.cancelAtPeriodEnd ? (
        <p className="notice">Cancellation is scheduled for period end.</p>
      ) : null}
      {subscription.pendingPlanId ? <p className="notice">A downgrade is scheduled for the next renewal.</p> : null}
      {subscription.nextRetryAt ? <p className="notice">Next retry: {formatDate(subscription.nextRetryAt)}</p> : null}
      <div className="action-row">
        <Button
          variant="danger-outline"
          disabled={busy || subscription.cancelAtPeriodEnd || subscription.status === 'past_due'}
          onClick={() => onCancel('period_end')}
        >
          Cancel at period end
        </Button>
        <Button variant="danger" disabled={busy} onClick={() => onCancel('immediate')}>
          Cancel immediately
        </Button>
      </div>
    </Card>
  );
}
