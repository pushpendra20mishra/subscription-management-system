import { addDays } from '@/domain/dates.js';
import type { IsoDate } from '@/types/common.js';

export const RETRY_OFFSETS_DAYS = [1, 3, 5] as const;

export const MAX_RETRY_ATTEMPTS = RETRY_OFFSETS_DAYS.length;

export function nextRetryDate(originalFailureDate: IsoDate, completedRetries: number): IsoDate | null {
  const offset = RETRY_OFFSETS_DAYS[completedRetries];
  if (offset === undefined) {
    return null;
  }
  return addDays(originalFailureDate, offset);
}

export function hasExhaustedRetries(completedRetries: number): boolean {
  return completedRetries >= MAX_RETRY_ATTEMPTS;
}
