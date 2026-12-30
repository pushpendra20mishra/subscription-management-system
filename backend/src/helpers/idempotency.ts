import { conflict } from '@/helpers/errors.js';
import type { Queryable } from '@/types/common.js';
import type { IdempotencyRow } from '@/types/rows.js';
import type { ServiceResult } from '@/types/requests.js';
import { simulatedTimestamp } from '@/utils/dates.js';

export async function readIdempotency(
  db: Queryable,
  key: string,
  fingerprint: string,
  conflictMessage: string,
): Promise<ServiceResult | null> {
  const existing = await db.query<IdempotencyRow>(
    'SELECT request_fingerprint, response_status, response_body FROM api_idempotency WHERE idempotency_key = $1',
    [key],
  );
  const replay = existing.rows[0];
  if (!replay) {
    return null;
  }
  if (replay.request_fingerprint !== fingerprint) {
    throw conflict('IDEMPOTENCY_CONFLICT', conflictMessage);
  }
  return { status: replay.response_status, body: replay.response_body };
}

export async function storeIdempotency(
  db: Queryable,
  key: string,
  fingerprint: string,
  status: number,
  body: unknown,
  today: string,
): Promise<void> {
  await db.query(
    `INSERT INTO api_idempotency
      (idempotency_key, request_fingerprint, response_status, response_body, created_at)
     VALUES ($1, $2, $3, $4::jsonb, $5)
     ON CONFLICT (idempotency_key) DO NOTHING`,
    [key, fingerprint, status, JSON.stringify(body), simulatedTimestamp(today)],
  );
}
