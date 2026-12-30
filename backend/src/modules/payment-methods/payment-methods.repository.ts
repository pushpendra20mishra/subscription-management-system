import { mapPaymentMethod } from '@/shared/db-mappers.js';
import type { Queryable } from '@/types/common.js';
import type { PaymentMethodRecord } from '@/types/records.js';
import type { PaymentMethodRow } from '@/types/rows.js';

export class PaymentMethodsRepository {
  constructor(private readonly db: Queryable) {}

  async insert(method: PaymentMethodRecord): Promise<void> {
    await this.db.query(
      `INSERT INTO payment_methods
        (id, user_id, gateway_token, last4, brand, exp_month, exp_year, created_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
      [
        method.id,
        method.userId,
        method.gatewayToken,
        method.last4,
        method.brand,
        method.expMonth,
        method.expYear,
        method.createdAt,
      ],
    );
  }

  async getById(id: string): Promise<PaymentMethodRecord | null> {
    const result = await this.db.query<PaymentMethodRow>(
      'SELECT * FROM payment_methods WHERE id = $1',
      [id],
    );
    return result.rows[0] ? mapPaymentMethod(result.rows[0]) : null;
  }
}
