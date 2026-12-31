import type { ButtonVariant } from '@/types/components';
import type {
  BillingCycle,
  CancelMode,
  CardFormState,
  Invoice,
  PaymentMethod,
  Plan,
  PlanPreview,
  Subscription,
} from '@/types/billing';

export interface ConfirmActionModalProps {
  open: boolean;
  title: string;
  message: string;
  confirmLabel: string;
  confirmVariant?: ButtonVariant;
  busy: boolean;
  confirmDisabled?: boolean;
  onClose: () => void;
  onConfirm: () => void;
}

export interface UpdatePaymentModalProps {
  open: boolean;
  cardForm: CardFormState;
  paymentMethod: PaymentMethod | null;
  busy: boolean;
  onCardChange: (value: CardFormState) => void;
  onClose: () => void;
  onSave: () => void;
}

export interface CancelSubscriptionCardProps {
  subscription: Subscription;
  busy: boolean;
  onCancel: (mode: CancelMode) => void;
}

export interface BillingSimulationCardProps {
  busy: boolean;
  hasSubscription: boolean;
  onSimulateNext: () => void;
  onAdvanceDays: () => void;
}

export interface InvoiceHistoryProps {
  invoices: Invoice[];
}

export interface PaymentMethodCardProps {
  paymentMethod: PaymentMethod;
  busy: boolean;
  onUpdate: () => void;
}

export interface CheckoutPanelProps {
  selectedPlan: Plan | null;
  cycleLabel: string;
  cardForm: CardFormState;
  busy: boolean;
  onCardChange: (value: CardFormState) => void;
  onSubmit: () => void;
}

export interface PlanCatalogProps {
  plans: Plan[];
  cycle: BillingCycle;
  selectedPlanId: string;
  subscription: Subscription | null;
  currentPlan: Plan | null;
  preview: PlanPreview | null;
  busy: boolean;
  planChangeBlocked: boolean;
  onCycleChange: (cycle: BillingCycle) => void;
  onSelectPlan: (planId: string) => void;
  onPlanAction: (planId: string) => void;
}

export interface PlanCardProps {
  plan: Plan;
  cycle: BillingCycle;
  selected: boolean;
  current: boolean;
  disabled?: boolean;
  actionLabel: string;
  actionDisabled?: boolean;
  onSelect: () => void;
  onAction: () => void;
}

export interface CurrentSubscriptionCardProps {
  subscription: Subscription;
  plan: Plan | null;
  pendingPlan: Plan | null;
  paymentMethod: PaymentMethod | null;
}

export interface CardFormProps {
  value: CardFormState;
  disabled?: boolean;
  onChange: (value: CardFormState) => void;
}
