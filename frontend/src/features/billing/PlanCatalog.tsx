import { Card, SegmentedControl } from '@/components/common';
import { PlanCard } from '@/features/billing/PlanCard';
import { planActionLabel } from '@/helpers/billing';
import type { PlanCatalogProps } from '@/types/billing-ui';
import { formatUsd } from '@/utils/format';

export function PlanCatalog({
  plans,
  cycle,
  selectedPlanId,
  subscription,
  currentPlan,
  preview,
  busy,
  planChangeBlocked,
  onCycleChange,
  onSelectPlan,
  onPlanAction,
}: PlanCatalogProps) {
  return (
    <Card
      title="Plans"
      action={
        <SegmentedControl
          value={cycle}
          disabled={Boolean(subscription) || busy}
          options={[
            { value: 'monthly', label: 'Monthly' },
            { value: 'yearly', label: 'Yearly' },
          ]}
          onChange={onCycleChange}
        />
      }
    >
      <div className="plan-grid">
        {plans.map((plan) => {
          const isCurrent = subscription?.planId === plan.id;
          const label = planActionLabel(plan, subscription, currentPlan, selectedPlanId);

          return (
            <PlanCard
              key={plan.id}
              plan={plan}
              cycle={cycle}
              selected={selectedPlanId === plan.id}
              current={Boolean(isCurrent)}
              disabled={busy}
              actionLabel={label}
              actionDisabled={Boolean(subscription) && (planChangeBlocked || isCurrent)}
              onSelect={() => onSelectPlan(plan.id)}
              onAction={() => {
                onSelectPlan(plan.id);
                if (subscription && !isCurrent) {
                  onPlanAction(plan.id);
                }
              }}
            />
          );
        })}
      </div>
      {preview && preview.kind !== 'same' ? (
        <p className="plan-preview">
          {preview.kind === 'upgrade'
            ? `Upgrade due now: ${formatUsd(preview.amountDueCents)}`
            : 'Downgrade applies at the next renewal.'}
        </p>
      ) : null}
    </Card>
  );
}
