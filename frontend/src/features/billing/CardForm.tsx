import { TextField } from '@/components/common';
import type { CardFormProps } from '@/types/billing-ui';
import { detectCardBrand, digitsOnly, formatCardNumber, formatExpiry } from '@/utils/card';
import { formatBrand } from '@/utils/format';

export function CardForm({ value, disabled = false, onChange }: CardFormProps) {
  const brand = detectCardBrand(value.number);

  return (
    <div className="card-form">
      <TextField
        label="Card number"
        inputMode="numeric"
        autoComplete="cc-number"
        value={formatCardNumber(value.number)}
        disabled={disabled}
        onChange={(event) => onChange({ ...value, number: event.target.value })}
        hint={brand === 'unknown' ? null : <span className="card-brand">{formatBrand(brand)}</span>}
      />
      <div className="card-form-row">
        <TextField
          label="Expiry date"
          inputMode="numeric"
          autoComplete="cc-exp"
          placeholder="MM / YYYY"
          value={value.expiry}
          disabled={disabled}
          onChange={(event) => onChange({ ...value, expiry: formatExpiry(event.target.value) })}
        />
        <TextField
          label="CVV"
          inputMode="numeric"
          autoComplete="cc-csc"
          value={value.cvv}
          disabled={disabled}
          onChange={(event) => onChange({ ...value, cvv: digitsOnly(event.target.value).slice(0, 4) })}
        />
      </div>
    </div>
  );
}
