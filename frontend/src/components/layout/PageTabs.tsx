import { cx } from '@/helpers/class-names';
import type { PageTab, PageTabsProps } from '@/types/components';

export const PAGE_TABS: Array<{ id: PageTab; label: string }> = [
  { id: 'subscription', label: 'Subscription' },
  { id: 'plans', label: 'Plans' },
  { id: 'invoices', label: 'Invoices' },
  { id: 'simulation', label: 'Simulation' },
];

export function PageTabs({ value, onChange }: PageTabsProps) {
  return (
    <div className="page-tabs" role="tablist" aria-label="Billing sections">
      {PAGE_TABS.map((tab) => (
        <button
          key={tab.id}
          type="button"
          role="tab"
          id={`tab-${tab.id}`}
          aria-selected={value === tab.id}
          aria-controls={`panel-${tab.id}`}
          className={cx('page-tab', value === tab.id && 'is-active')}
          onClick={() => onChange(tab.id)}
        >
          {tab.label}
        </button>
      ))}
    </div>
  );
}
