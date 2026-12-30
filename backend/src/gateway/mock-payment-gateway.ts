import type { Pool } from 'pg';
import type { SimulatedClock } from '@/utils/clock.js';
import { isExpiredCard } from '@/domain/dates.js';
import { badRequest, conflict } from '@/shared/errors.js';
import type { Queryable } from '@/types/common.js';
import type {
  ChargeRequest,
  ChargeResult,
  PaymentGateway,
  TokenizeRequest,
  TokenizeResult,
} from '@/types/gateway.js';
import type { StoredChargeRow, StoredTokenRow } from '@/types/rows.js';
import { behaviorForCard, detectBrand, digitsOnly, expectedCvvLength, last4, luhnValid } from '@/utils/cards.js';
import { simulatedTimestamp } from '@/utils/dates.js';
import { chargeFingerprint } from '@/utils/hash.js';
import { createId } from '@/utils/ids.js';

export class MockPaymentGateway implements PaymentGateway {
  constructor(
    private readonly db: Pool,
    private readonly clock: SimulatedClock,
  ) {}

  async tokenize(request: TokenizeRequest, db: Queryable = this.db): Promise<TokenizeResult> {
    const number = digitsOnly(request.number);
    const brand = detectBrand(number);
    const today = await this.clock.today(db);

    if (!luhnValid(number)) {
      throw badRequest('INVALID_CARD', 'Card number is invalid.');
    }
    if (!Number.isInteger(request.expMonth) || request.expMonth < 1 || request.expMonth > 12) {
      throw badRequest('INVALID_EXPIRY', 'Expiry month must be between 1 and 12.');
    }
    if (!Number.isInteger(request.expYear) || request.expYear < 2000 || request.expYear > 2100) {
      throw badRequest('INVALID_EXPIRY', 'Expiry year is invalid.');
    }
    if (isExpiredCard(request.expMonth, request.expYear, today)) {
      throw badRequest('CARD_EXPIRED', 'Card is expired.');
    }
    if (!/^\d+$/.test(request.cvv) || request.cvv.length !== expectedCvvLength(brand)) {
      throw badRequest('INVALID_CVV', 'CVV is invalid.');
    }

    const token = createId('tok');
    await db.query(
      `INSERT INTO gateway_payment_methods
        (token, last4, brand, behavior, successful_charges, exp_month, exp_year, created_at)
       VALUES ($1, $2, $3, $4, 0, $5, $6, $7)`,
      [
        token,
        last4(number),
        brand,
        behaviorForCard(number),
        request.expMonth,
        request.expYear,
        simulatedTimestamp(today),
      ],
    );

    return {
      token,
      last4: last4(number),
      brand,
      expMonth: request.expMonth,
      expYear: request.expYear,
    };
  }

  async charge(request: ChargeRequest, db: Queryable = this.db): Promise<ChargeResult> {
    if (!Number.isInteger(request.amountCents) || request.amountCents < 0) {
      throw badRequest('INVALID_AMOUNT', 'Charge amount must be a non-negative integer in cents.');
    }
    if (!request.idempotencyKey.trim()) {
      throw badRequest('IDEMPOTENCY_KEY_REQUIRED', 'An idempotency key is required to charge a card.');
    }

    const existing = await db.query<StoredChargeRow>(
      'SELECT * FROM gateway_charges WHERE idempotency_key = $1',
      [request.idempotencyKey],
    );
    const nextFingerprint = chargeFingerprint(request.paymentMethodToken, request.amountCents);
    const stored = existing.rows[0];

    if (stored) {
      if (stored.request_fingerprint !== nextFingerprint) {
        throw conflict(
          'IDEMPOTENCY_CONFLICT',
          'This idempotency key was already used with a different charge payload.',
        );
      }
      return {
        id: stored.id,
        status: stored.status,
        amountCents: stored.amount_cents,
        failureReason: stored.failure_reason,
        replayed: true,
      };
    }

    const methodResult = await db.query<StoredTokenRow>(
      'SELECT * FROM gateway_payment_methods WHERE token = $1',
      [request.paymentMethodToken],
    );
    const method = methodResult.rows[0];
    if (!method) {
      throw badRequest('UNKNOWN_PAYMENT_METHOD', 'Payment method token was not found.');
    }

    const today = await this.clock.today(db);
    const expired = isExpiredCard(method.exp_month, method.exp_year, today);
    const failed = expired || this.shouldFail(method);
    const status = failed ? 'failed' : 'succeeded';
    const failureReason = expired ? 'card_expired' : failed ? 'card_declined' : null;
    const id = createId('ch');

    try {
      await db.query(
        `INSERT INTO gateway_charges
          (id, idempotency_key, request_fingerprint, amount_cents, payment_method_token, status, failure_reason, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [
          id,
          request.idempotencyKey,
          nextFingerprint,
          request.amountCents,
          request.paymentMethodToken,
          status,
          failureReason,
          simulatedTimestamp(today),
        ],
      );
    } catch (error) {
      if (!isUniqueViolation(error)) {
        throw error;
      }

      const raced = await db.query<StoredChargeRow>(
        'SELECT * FROM gateway_charges WHERE idempotency_key = $1',
        [request.idempotencyKey],
      );
      const existingCharge = raced.rows[0];
      if (!existingCharge) {
        throw error;
      }
      if (existingCharge.request_fingerprint !== nextFingerprint) {
        throw conflict(
          'IDEMPOTENCY_CONFLICT',
          'This idempotency key was already used with a different charge payload.',
        );
      }
      return {
        id: existingCharge.id,
        status: existingCharge.status,
        amountCents: existingCharge.amount_cents,
        failureReason: existingCharge.failure_reason,
        replayed: true,
      };
    }

    if (!failed) {
      await db.query(
        'UPDATE gateway_payment_methods SET successful_charges = successful_charges + 1 WHERE token = $1',
        [method.token],
      );
    }

    return {
      id,
      status,
      amountCents: request.amountCents,
      failureReason,
      replayed: false,
    };
  }

  private shouldFail(method: StoredTokenRow): boolean {
    if (method.behavior === 'always_fail') return true;
    if (method.behavior === 'fail_after_first' && method.successful_charges >= 1) return true;
    return false;
  }
}

function isUniqueViolation(error: unknown): boolean {
  return Boolean(error && typeof error === 'object' && 'code' in error && error.code === '23505');
}
