import type { Queryable } from '@/types/common.js';

export interface TokenizeRequest {
  number: string;
  expMonth: number;
  expYear: number;
  cvv: string;
}

export interface TokenizeResult {
  token: string;
  last4: string;
  brand: string;
  expMonth: number;
  expYear: number;
}

export interface ChargeRequest {
  amountCents: number;
  paymentMethodToken: string;
  idempotencyKey: string;
}

export interface ChargeResult {
  id: string;
  status: 'succeeded' | 'failed';
  amountCents: number;
  failureReason: string | null;
  replayed: boolean;
}

export interface PaymentGateway {
  tokenize(request: TokenizeRequest, db?: Queryable): Promise<TokenizeResult>;
  charge(request: ChargeRequest, db?: Queryable): Promise<ChargeResult>;
}
