import { describe, expect, it } from 'vitest';
import { hasExhaustedRetries, nextRetryDate } from '@/domain/retry-policy.js';

describe('retry policy', () => {
  it('schedules the first retry one day after the original failure', () => {
    expect(nextRetryDate('2026-02-01', 0)).toBe('2026-02-02');
  });

  it('schedules the second retry three days after the original failure', () => {
    expect(nextRetryDate('2026-02-01', 1)).toBe('2026-02-04');
  });

  it('schedules the third retry five days after the original failure', () => {
    expect(nextRetryDate('2026-02-01', 2)).toBe('2026-02-06');
  });

  it('returns no further retry after three failed retries', () => {
    expect(nextRetryDate('2026-02-01', 3)).toBeNull();
    expect(hasExhaustedRetries(3)).toBe(true);
  });
});
