import { Card } from '@/components/common';
import { invoiceStatusLabel } from '@/helpers/billing';
import type { InvoiceHistoryProps } from '@/types/billing-ui';
import { formatDate, formatUsd } from '@/utils/format';

export function InvoiceHistory({ invoices }: InvoiceHistoryProps) {
  return (
    <Card title="Invoices">
      {invoices.length === 0 ? <p className="muted">No invoices yet.</p> : null}
      {invoices.length > 0 ? (
        <div className="table-wrap">
          <table className="invoice-table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Description</th>
                <th>Amount</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {invoices.map((invoice) => (
                <tr key={invoice.id}>
                  <td>{formatDate(invoice.createdAt)}</td>
                  <td>{invoice.description}</td>
                  <td>{formatUsd(invoice.amountCents)}</td>
                  <td>{invoiceStatusLabel(invoice.status)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </Card>
  );
}
