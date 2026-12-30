import { describe, expect, it } from 'vitest';
import { calculateProration } from '@/domain/proration.js';

describe('proration', () => {
  it('charges the full difference when upgrading on the first day', () => {
    const result = calculateProration({
      oldPriceCents: 1000,
      newPriceCents: 3000,
      periodStart: '2026-01-01',
      periodEnd: '2026-01-31',
      asOf: '2026-01-01',
    });

    expect(result.totalDays).toBe(30);
    expect(result.remainingDays).toBe(30);
    expect(result.unusedCreditCents).toBe(1000);
    expect(result.remainingChargeCents).toBe(3000);
    expect(result.netCents).toBe(2000);
  });

  it('prorates a mid-cycle Basic to Pro upgrade', () => {
    const result = calculateProration({
      oldPriceCents: 1000,
      newPriceCents: 3000,
      periodStart: '2026-01-01',
      periodEnd: '2026-01-31',
      asOf: '2026-01-16',
    });

    expect(result.remainingDays).toBe(15);
    expect(result.unusedCreditCents).toBe(500);
    expect(result.remainingChargeCents).toBe(1500);
    expect(result.netCents).toBe(1000);
  });

  it('charges nothing on the period end date', () => {
    const result = calculateProration({
      oldPriceCents: 1000,
      newPriceCents: 3000,
      periodStart: '2026-01-01',
      periodEnd: '2026-01-31',
      asOf: '2026-01-31',
    });

    expect(result.remainingDays).toBe(0);
    expect(result.unusedCreditCents).toBe(0);
    expect(result.remainingChargeCents).toBe(0);
    expect(result.netCents).toBe(0);
  });

  it('rounds each prorated amount to the nearest cent', () => {
    const result = calculateProration({
      oldPriceCents: 1000,
      newPriceCents: 3000,
      periodStart: '2026-01-01',
      periodEnd: '2026-01-31',
      asOf: '2026-01-21',
    });

    expect(result.remainingDays).toBe(10);
    expect(result.unusedCreditCents).toBe(333);
    expect(result.remainingChargeCents).toBe(1000);
    expect(result.netCents).toBe(667);
  });
});
