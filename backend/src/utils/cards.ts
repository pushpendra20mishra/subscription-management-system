import type { CardBrand, GatewayBehavior } from '@/types/common.js';

export function digitsOnly(value: string): string {
  return value.replace(/\D/g, '');
}

export function last4(cardNumber: string): string {
  return digitsOnly(cardNumber).slice(-4);
}

export function detectBrand(cardNumber: string): CardBrand {
  const digits = digitsOnly(cardNumber);
  if (digits.startsWith('4')) return 'visa';
  if (/^5[1-5]/.test(digits)) return 'mastercard';
  if (digits.startsWith('34') || digits.startsWith('37')) return 'amex';
  return 'unknown';
}

export function luhnValid(cardNumber: string): boolean {
  const digits = digitsOnly(cardNumber);
  if (digits.length < 13 || digits.length > 19) {
    return false;
  }

  let sum = 0;
  let shouldDouble = false;
  for (let index = digits.length - 1; index >= 0; index -= 1) {
    let digit = Number(digits[index]);
    if (shouldDouble) {
      digit *= 2;
      if (digit > 9) digit -= 9;
    }
    sum += digit;
    shouldDouble = !shouldDouble;
  }
  return sum % 10 === 0;
}

export function behaviorForCard(cardNumber: string): GatewayBehavior {
  const ending = last4(cardNumber);
  if (ending === '0002') return 'always_fail';
  if (ending === '0341') return 'fail_after_first';
  return 'success';
}

export function expectedCvvLength(brand: string): number {
  return brand === 'amex' ? 4 : 3;
}
