import { FormEvent } from 'react';
import { Button, Modal } from '@/components/common';
import type { UpdatePaymentModalProps } from '@/types/billing-ui';
import { CardForm } from '@/features/billing/CardForm';
import { formatBrand } from '@/utils/format';

export function UpdatePaymentModal({
  open,
  cardForm,
  paymentMethod,
  busy,
  onCardChange,
  onClose,
  onSave,
}: UpdatePaymentModalProps) {
  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    onSave();
  }

  return (
    <Modal open={open} title="Update payment method" onClose={onClose}>
      <p className="muted">
        {paymentMethod
          ? `Current card: ${formatBrand(paymentMethod.brand)} ending in ${paymentMethod.last4}.`
          : 'Enter the new card details.'}
      </p>
      <form onSubmit={handleSubmit}>
        <CardForm value={cardForm} disabled={busy} onChange={onCardChange} />
        <div className="modal-actions">
          <Button variant="secondary" disabled={busy} onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={busy}>
            Save
          </Button>
        </div>
      </form>
    </Modal>
  );
}
