import { mapInvoice } from '@/helpers/db-mappers.js';
import type { Queryable } from '@/types/common.js';
import type { InvoiceLineItem, InvoiceRecord } from '@/types/records.js';
import type { InvoiceRow } from '@/types/rows.js';

export class InvoicesRepository {
  constructor(private readonly db: Queryable) {}

  async insert(invoice: InvoiceRecord, items: InvoiceLineItem[] | string): Promise<void> {
    await this.db.query(
      `INSERT INTO invoices
        (id, user_id, subscription_id, type, status, amount_cents, currency, description, created_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
      [
        invoice.id,
        invoice.userId,
        invoice.subscriptionId,
        invoice.type,
        invoice.status,
        invoice.amountCents,
        invoice.currency,
        invoice.description,
        invoice.createdAt,
      ],
    );

    const lineItems = typeof items === 'string' ? [{ description: items, amountCents: invoice.amountCents }] : items;
    for (const [index, item] of lineItems.entries()) {
      await this.db.query(
        `INSERT INTO invoice_items (id, invoice_id, description, amount_cents)
         VALUES ($1, $2, $3, $4)`,
        [`${invoice.id}_item_${index}`, invoice.id, item.description, item.amountCents],
      );
    }
  }

  async listByUserId(userId: string): Promise<InvoiceRecord[]> {
    const result = await this.db.query<InvoiceRow>(
      `SELECT * FROM invoices
       WHERE user_id = $1
       ORDER BY created_at DESC, recorded_at DESC, id DESC`,
      [userId],
    );
    return result.rows.map(mapInvoice);
  }
}
