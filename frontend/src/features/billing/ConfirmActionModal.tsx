import { Button, Modal } from '@/components/common';
import type { ConfirmActionModalProps } from '@/types/billing-ui';

export function ConfirmActionModal({
  open,
  title,
  message,
  confirmLabel,
  confirmVariant = 'primary',
  busy,
  confirmDisabled = false,
  onClose,
  onConfirm,
}: ConfirmActionModalProps) {
  return (
    <Modal open={open} title={title} onClose={busy ? () => undefined : onClose}>
      <p>{message}</p>
      <div className="modal-actions">
        <Button variant="secondary" disabled={busy} onClick={onClose}>
          Go back
        </Button>
        <Button variant={confirmVariant} disabled={busy || confirmDisabled} onClick={onConfirm}>
          {confirmLabel}
        </Button>
      </div>
    </Modal>
  );
}
