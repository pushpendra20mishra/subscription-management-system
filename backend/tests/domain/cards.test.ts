import { describe, expect, it } from 'vitest';
import {
  behaviorForCard,
  detectBrand,
  last4,
  luhnValid,
} from '@/utils/cards.js';

describe('cards', () => {
  it('accepts a Luhn-valid Visa test card', () => {
    expect(luhnValid('4242424242424242')).toBe(true);
  });

  it('rejects a card number that fails the Luhn check', () => {
    expect(luhnValid('4242424242424241')).toBe(false);
  });

  it('detects Visa from a leading 4', () => {
    expect(detectBrand('4242424242424242')).toBe('visa');
  });

  it('detects a 2-series Mastercard', () => {
    expect(detectBrand('2223000048400011')).toBe('mastercard');
  });

  it('returns the last four digits', () => {
    expect(last4('4242 4242 4242 4242')).toBe('4242');
  });

  it('marks cards ending in 0002 as always failing', () => {
    expect(behaviorForCard('4000000000000002')).toBe('always_fail');
  });

  it('marks cards ending in 0341 as failing after the first success', () => {
    expect(behaviorForCard('4000000000000341')).toBe('fail_after_first');
  });

  it('marks a normal success card as successful', () => {
    expect(behaviorForCard('4242424242424242')).toBe('success');
  });
});
