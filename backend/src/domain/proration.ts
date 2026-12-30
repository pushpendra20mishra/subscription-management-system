import { diffDays } from '@/domain/dates.js';
import type { ProrationInput, ProrationResult } from '@/types/requests.js';
import { roundToNearestCent } from '@/utils/money.js';

export type { ProrationInput, ProrationResult };

export function calculateProration(input: ProrationInput): ProrationResult {
  if (!Number.isInteger(input.oldPriceCents) || !Number.isInteger(input.newPriceCents)) {
    throw new Error('Plan prices must be integer cents');
  }

  const totalDays = diffDays(input.periodStart, input.periodEnd);
  if (totalDays <= 0) {
    throw new Error('Billing period must contain at least one day');
  }

  const remainingDays = Math.min(totalDays, Math.max(0, diffDays(input.asOf, input.periodEnd)));
  const unusedCreditCents = roundToNearestCent((input.oldPriceCents * remainingDays) / totalDays);
  const remainingChargeCents = roundToNearestCent((input.newPriceCents * remainingDays) / totalDays);

  return {
    totalDays,
    remainingDays,
    unusedCreditCents,
    remainingChargeCents,
    netCents: remainingChargeCents - unusedCreditCents,
  };
}
