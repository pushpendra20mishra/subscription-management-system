import type { PageHeaderProps } from '@/types/components';
import { formatDate } from '@/utils/format';

export function PageHeader({ currentDate }: PageHeaderProps) {
  return (
    <header className="page-header">
      <div>
        <h1>Plans & Billing</h1>
        <p className="page-subtitle">Subscription, plans, invoices, and simulation.</p>
      </div>
      <p className="billing-date">
        Billing date
        <strong>{currentDate ? formatDate(currentDate) : '—'}</strong>
      </p>
    </header>
  );
}
