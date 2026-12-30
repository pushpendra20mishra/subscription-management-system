import { describe, expect, it } from 'vitest';
import { formatUsd, roundToNearestCent } from '@/utils/money.js';

describe('money', () => {
  it('rounds 0.5 cents up to the nearest cent', () => {
    expect(roundToNearestCent(10.5)).toBe(11);
  });

  it('rounds 0.4 cents down to the nearest cent', () => {
    expect(roundToNearestCent(10.4)).toBe(10);
  });

  it('formats cents as USD', () => {
    expect(formatUsd(1000)).toBe('$10.00');
  });

  it('formats a negative cent amount as USD', () => {
    expect(formatUsd(-250)).toBe('-$2.50');
  });
});
