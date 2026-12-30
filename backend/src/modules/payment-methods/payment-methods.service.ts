import type { Pool } from 'pg';
import type { SimulatedClock } from '@/utils/clock.js';
import { config } from '@/config.js';
import { withTransaction } from '@/db/transaction.js';
import { toPublicPaymentMethod } from '@/shared/payment-method.js';
import type { PaymentGateway } from '@/types/gateway.js';
import type { CardInput, PaymentMethodRecord } from '@/types/records.js';
import { simulatedTimestamp } from '@/utils/dates.js';
import { createId } from '@/utils/ids.js';
import { PaymentMethodsRepository } from '@/modules/payment-methods/payment-methods.repository.js';
import { SubscriptionsRepository } from '@/modules/subscriptions/subscriptions.repository.js';

export class PaymentMethodsService {
  constructor(
    private readonly db: Pool,
    private readonly clock: SimulatedClock,
    private readonly gateway: PaymentGateway,
  ) {}

  async updatePaymentMethod(card: CardInput) {
    return withTransaction(this.db, async (client) => {
      await this.clock.lock(client);
      const today = await this.clock.today(client);
      const createdAt = simulatedTimestamp(today);
      const token = await this.gateway.tokenize(card, client);
      const subscriptions = new SubscriptionsRepository(client);
      const paymentMethods = new PaymentMethodsRepository(client);
      const paymentMethod: PaymentMethodRecord = {
        id: createId('pm'),
        userId: config.demoUserId,
        gatewayToken: token.token,
        last4: token.last4,
        brand: token.brand as PaymentMethodRecord['brand'],
        expMonth: token.expMonth,
        expYear: token.expYear,
        createdAt,
      };
      await paymentMethods.insert(paymentMethod);

      const open = await subscriptions.findOpenByUserId(config.demoUserId, true);
      if (open) {
        await subscriptions.update({
          ...open,
          paymentMethodId: paymentMethod.id,
          updatedAt: createdAt,
        });
      }

      return {
        paymentMethod: toPublicPaymentMethod(paymentMethod),
        subscription: open
          ? {
              ...open,
              paymentMethodId: paymentMethod.id,
              updatedAt: createdAt,
            }
          : null,
      };
    });
  }
}
