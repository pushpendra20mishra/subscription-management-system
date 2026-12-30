import type { CardBrand, CardFormState, CardInput } from '@/types/billing';

export const DEFAULT_CARD_FORM: CardFormState = {
  number: '4242424242424242',
  expiry: '12 / 2030',
  cvv: '123',
};

export function digitsOnly(value: string): string {
  return value.replace(/\D/g, '');
}

export function formatCardNumber(value: string): string {
  return digitsOnly(value)
    .slice(0, 19)
    .replace(/(\d{4})(?=\d)/g, '$1 ')
    .trim();
}

export function formatExpiry(value: string): string {
  const digits = digitsOnly(value).slice(0, 6);
  if (digits.length <= 2) {
    return digits;
  }
  return `${digits.slice(0, 2)} / ${digits.slice(2)}`;
}

export function detectCardBrand(value: string): CardBrand {
  const digits = digitsOnly(value);
  if (digits.startsWith('4')) return 'visa';
  if (/^5[1-5]/.test(digits) || /^2[2-7]/.test(digits)) return 'mastercard';
  if (/^3[47]/.test(digits)) return 'amex';
  return 'unknown';
}

export function formatCardExpiry(expMonth: number, expYear: number): string {
  return `${String(expMonth).padStart(2, '0')}/${expYear}`;
}

export function cardFormForPaymentUpdate(
  currentForm: CardFormState,
  paymentMethod: { last4: string; expMonth: number; expYear: number } | null,
): CardFormState {
  const expiry = paymentMethod
    ? formatExpiry(`${String(paymentMethod.expMonth).padStart(2, '0')}${paymentMethod.expYear}`)
    : currentForm.expiry;
  const matchesSavedCard = Boolean(
    paymentMethod && digitsOnly(currentForm.number).endsWith(paymentMethod.last4),
  );

  if (matchesSavedCard) {
    return {
      number: currentForm.number,
      expiry,
      cvv: currentForm.cvv,
    };
  }

  return {
    number: '',
    expiry,
    cvv: '',
  };
}

export function parseCardForm(form: CardFormState): CardInput {
  const expiryDigits = digitsOnly(form.expiry);
  const expMonth = Number(expiryDigits.slice(0, 2));
  const yearDigits = expiryDigits.slice(2);
  const expYear = yearDigits.length === 2 ? 2000 + Number(yearDigits) : Number(yearDigits);

  return {
    number: digitsOnly(form.number),
    expMonth,
    expYear,
    cvv: digitsOnly(form.cvv),
  };
}
