import type { PaymentMethodRecord, PublicPaymentMethod } from '@/types/records.js';

export function toPublicPaymentMethod(paymentMethod: PaymentMethodRecord): PublicPaymentMethod {
  return {
    id: paymentMethod.id,
    last4: paymentMethod.last4,
    brand: paymentMethod.brand,
    expMonth: paymentMethod.expMonth,
    expYear: paymentMethod.expYear,
    createdAt: paymentMethod.createdAt,
  };
}
