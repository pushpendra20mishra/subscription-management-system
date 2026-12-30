import { describe, expect, it } from 'vitest';
import {
  assertTransition,
  canTransition,
  classifyPlanChange,
  isOpenStatus,
} from '@/domain/subscription-state.js';

describe('subscription state', () => {
  it('allows an active subscription to become past due', () => {
    expect(canTransition('active', 'past_due')).toBe(true);
  });

  it('allows a past due subscription to recover to active', () => {
    expect(canTransition('past_due', 'active')).toBe(true);
  });

  it('rejects moving a cancelled subscription back to active', () => {
    expect(canTransition('cancelled', 'active')).toBe(false);
    expect(() => assertTransition('cancelled', 'active')).toThrow(
      'Illegal subscription transition: cancelled -> active',
    );
  });

  it('treats active and past due as open statuses', () => {
    expect(isOpenStatus('active')).toBe(true);
    expect(isOpenStatus('past_due')).toBe(true);
    expect(isOpenStatus('cancelled')).toBe(false);
  });

  it('classifies a higher rank plan as an upgrade', () => {
    expect(classifyPlanChange(1, 2)).toBe('upgrade');
  });

  it('classifies a lower rank plan as a downgrade', () => {
    expect(classifyPlanChange(3, 1)).toBe('downgrade');
  });

  it('classifies the same rank as no plan change', () => {
    expect(classifyPlanChange(2, 2)).toBe('same');
  });
});
