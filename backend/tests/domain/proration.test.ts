import { describe, expect, it } from 'vitest';
import { calculateProration } from '@/domain/proration.js';

describe('proration', () => {
  it('charges the full difference when upgrading on the first day', () => {
    const result = calculateProration({
      oldPriceCents: 1000,
      newPriceCents: 3000,
      periodStart: '2026-01-01',
      periodEnd: '2026-02-01',
      asOf: '2026-01-01',
    });

    expect(result.totalDays).toBe(31);
    expect(result.remainingDays).toBe(31);
    expect(result.unusedCreditCents).toBe(1000);
    expect(result.remainingChargeCents).toBe(3000);
    expect(result.netCents).toBe(2000);
  });

  it('prorates a mid-cycle Basic to Pro upgrade', () => {
    const result = calculateProration({
      oldPriceCents: 1000,
      newPriceCents: 3000,
      periodStart: '2026-01-01',
      periodEnd: '2026-02-01',
      asOf: '2026-01-16',
    });

    expect(result.totalDays).toBe(31);
    expect(result.remainingDays).toBe(16);
    expect(result.unusedCreditCents).toBe(516);
    expect(result.remainingChargeCents).toBe(1548);
    expect(result.netCents).toBe(1032);
  });

  it('charges nothing on the period end date', () => {
    const result = calculateProration({
      oldPriceCents: 1000,
      newPriceCents: 3000,
      periodStart: '2026-01-01',
      periodEnd: '2026-02-01',
      asOf: '2026-02-01',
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
      periodEnd: '2026-02-01',
      asOf: '2026-01-21',
    });

    expect(result.remainingDays).toBe(11);
    expect(result.unusedCreditCents).toBe(355);
    expect(result.remainingChargeCents).toBe(1065);
    expect(result.netCents).toBe(710);
  });
});
