import { Badge, Card } from '@/components/common';
import { nextBillingMetric, subscriptionStatusLabel, subscriptionStatusTone } from '@/helpers/billing';
import type { CurrentSubscriptionCardProps } from '@/types/billing-ui';
import { formatBrand, formatCyclePrice, formatDate, planPriceCents } from '@/utils/format';

export function CurrentSubscriptionCard({
  subscription,
  plan,
  pendingPlan,
  paymentMethod,
}: CurrentSubscriptionCardProps) {
  const amount = plan ? planPriceCents(plan, subscription.billingCycle) : 0;
  const nextDate = nextBillingMetric(subscription);

  return (
    <Card className="subscription-banner">
      <div className="subscription-banner-top">
        <h2>Current subscription</h2>
        <Badge tone={subscriptionStatusTone(subscription.status)}>
          {subscriptionStatusLabel(subscription.status)}
        </Badge>
      </div>
      <div className="subscription-metrics">
        <div>
          <p className="metric-label">Current plan</p>
          <p className="metric-value">{plan?.name ?? subscription.planId}</p>
        </div>
        <div>
          <p className="metric-label">Billing amount</p>
          <p className="metric-value">{formatCyclePrice(amount, subscription.billingCycle)}</p>
        </div>
        <div>
          <p className="metric-label">{nextDate.label}</p>
          <p className="metric-value">{formatDate(nextDate.date)}</p>
        </div>
      </div>
      {pendingPlan ? (
        <p className="notice">Downgrade to {pendingPlan.name} is scheduled for the next renewal.</p>
      ) : null}
      <p className="muted">
        {paymentMethod
          ? `${formatBrand(paymentMethod.brand)} •••• ${paymentMethod.last4}`
          : 'No card on file'}
      </p>
    </Card>
  );
}
