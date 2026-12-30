import { mapSubscription } from '@/shared/db-mappers.js';
import type { Queryable } from '@/types/common.js';
import type { SubscriptionRecord } from '@/types/records.js';
import type { SubscriptionRow } from '@/types/rows.js';

export class SubscriptionsRepository {
  constructor(private readonly db: Queryable) {}

  async findOpenByUserId(userId: string, forUpdate = false): Promise<SubscriptionRecord | null> {
    const result = await this.db.query<SubscriptionRow>(
      `SELECT * FROM subscriptions
       WHERE user_id = $1 AND status IN ('active', 'past_due')
       LIMIT 1
       ${forUpdate ? 'FOR UPDATE' : ''}`,
      [userId],
    );
    return result.rows[0] ? mapSubscription(result.rows[0]) : null;
  }

  async findByIdForUpdate(id: string): Promise<SubscriptionRecord | null> {
    const result = await this.db.query<SubscriptionRow>(
      'SELECT * FROM subscriptions WHERE id = $1 FOR UPDATE',
      [id],
    );
    return result.rows[0] ? mapSubscription(result.rows[0]) : null;
  }

  async findById(id: string): Promise<SubscriptionRecord | null> {
    const result = await this.db.query<SubscriptionRow>('SELECT * FROM subscriptions WHERE id = $1', [id]);
    return result.rows[0] ? mapSubscription(result.rows[0]) : null;
  }

  async update(subscription: SubscriptionRecord): Promise<void> {
    await this.db.query(
      `UPDATE subscriptions SET
        plan_id = $2,
        billing_cycle = $3,
        status = $4,
        current_period_start = $5,
        current_period_end = $6,
        cancel_at_period_end = $7,
        pending_plan_id = $8,
        retry_count = $9,
        renewal_failed_on = $10,
        next_retry_at = $11,
        payment_method_id = $12,
        cancelled_at = $13,
        billing_anchor_day = $14,
        updated_at = $15
       WHERE id = $1`,
      [
        subscription.id,
        subscription.planId,
        subscription.billingCycle,
        subscription.status,
        subscription.currentPeriodStart,
        subscription.currentPeriodEnd,
        subscription.cancelAtPeriodEnd,
        subscription.pendingPlanId,
        subscription.retryCount,
        subscription.renewalFailedOn,
        subscription.nextRetryAt,
        subscription.paymentMethodId,
        subscription.cancelledAt,
        subscription.billingAnchorDay,
        subscription.updatedAt,
      ],
    );
  }

  async insert(subscription: SubscriptionRecord): Promise<void> {
    await this.db.query(
      `INSERT INTO subscriptions (
        id, user_id, plan_id, billing_cycle, status, current_period_start, current_period_end,
        cancel_at_period_end, pending_plan_id, retry_count, renewal_failed_on, next_retry_at,
        payment_method_id, cancelled_at, billing_anchor_day, created_at, updated_at
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17)`,
      [
        subscription.id,
        subscription.userId,
        subscription.planId,
        subscription.billingCycle,
        subscription.status,
        subscription.currentPeriodStart,
        subscription.currentPeriodEnd,
        subscription.cancelAtPeriodEnd,
        subscription.pendingPlanId,
        subscription.retryCount,
        subscription.renewalFailedOn,
        subscription.nextRetryAt,
        subscription.paymentMethodId,
        subscription.cancelledAt,
        subscription.billingAnchorDay,
        subscription.createdAt,
        subscription.updatedAt,
      ],
    );
  }

}
