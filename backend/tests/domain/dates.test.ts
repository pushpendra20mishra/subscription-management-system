import { describe, expect, it } from 'vitest';
import {
  addBillingPeriod,
  addDays,
  addMonthsClamped,
  diffDays,
  isExpiredCard,
  isIsoDate,
} from '@/domain/dates.js';

describe('dates', () => {
  it('accepts a real calendar date', () => {
    expect(isIsoDate('2026-01-31')).toBe(true);
  });

  it('rejects an impossible calendar date', () => {
    expect(isIsoDate('2026-02-31')).toBe(false);
  });

  it('adds days across a month boundary', () => {
    expect(addDays('2026-01-31', 1)).toBe('2026-02-01');
  });

  it('counts whole days between two dates', () => {
    expect(diffDays('2026-01-01', '2026-01-31')).toBe(30);
  });

  it('clamps 31 January plus one month to February month-end', () => {
    expect(addMonthsClamped('2026-01-31', 1)).toBe('2026-02-28');
  });

  it('clamps 31 January plus one month in a leap year', () => {
    expect(addMonthsClamped('2024-01-31', 1)).toBe('2024-02-29');
  });

  it('adds one monthly billing period', () => {
    expect(addBillingPeriod('2026-03-15', 'monthly')).toBe('2026-04-15');
  });

  it('adds one yearly billing period', () => {
    expect(addBillingPeriod('2026-03-15', 'yearly')).toBe('2027-03-15');
  });

  it('treats a card as expired after its expiry month', () => {
    expect(isExpiredCard(1, 2026, '2026-02-01')).toBe(true);
  });

  it('treats a card as valid during its expiry month', () => {
    expect(isExpiredCard(2, 2026, '2026-02-28')).toBe(false);
  });
});
