import { Button } from '@/components/common';
import { cx } from '@/helpers/class-names';
import type { PlanCardProps } from '@/types/billing-ui';
import { formatUsd, planPriceCents } from '@/utils/format';

export function PlanCard({
  plan,
  cycle,
  selected,
  current,
  disabled = false,
  actionLabel,
  actionDisabled = false,
  onSelect,
  onAction,
}: PlanCardProps) {
  const price = planPriceCents(plan, cycle);

  return (
    <article className={cx('plan-card', (selected || current) && 'is-selected', current && 'is-current')}>
      <button type="button" className="plan-select" onClick={onSelect} aria-pressed={selected}>
        <h3>{plan.name}</h3>
        <p className="plan-price">
          {formatUsd(price)}
          <span>/{cycle === 'monthly' ? 'mo' : 'yr'}</span>
        </p>
        <ul>
          {plan.features.map((feature) => (
            <li key={feature}>{feature}</li>
          ))}
        </ul>
      </button>
      <Button
        variant={current ? 'secondary' : 'primary'}
        block
        disabled={disabled || actionDisabled || current}
        onClick={onAction}
      >
        {actionLabel}
      </Button>
    </article>
  );
}
