import { Button, Card } from '@/components/common';
import type { PaymentMethodCardProps } from '@/types/billing-ui';
import { formatCardExpiry } from '@/utils/card';
import { formatBrand } from '@/utils/format';

export function PaymentMethodCard({ paymentMethod, busy, onUpdate }: PaymentMethodCardProps) {
  return (
    <Card title="Payment method">
      <div className="payment-method-row">
        <div>
          <p className="metric-value">
            {formatBrand(paymentMethod.brand)} ending in {paymentMethod.last4}
          </p>
          <p className="muted">Expires {formatCardExpiry(paymentMethod.expMonth, paymentMethod.expYear)}</p>
        </div>
        <Button variant="secondary" disabled={busy} onClick={onUpdate}>
          Update card
        </Button>
      </div>
    </Card>
  );
}
