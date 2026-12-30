import { createHash } from 'node:crypto';

export function sha256(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

export function fingerprintPayload(payload: unknown): string {
  return sha256(JSON.stringify(payload));
}

export function chargeFingerprint(token: string, amountCents: number): string {
  return sha256(`${token}:${amountCents}`);
}
