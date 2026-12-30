import { cx } from '@/helpers/class-names';
import type { TextFieldProps } from '@/types/components';

export function TextField({ label, hint, id, className = '', ...props }: TextFieldProps) {
  const fieldId = id ?? label.toLowerCase().replace(/\s+/g, '-');

  return (
    <label className={cx('field', className)} htmlFor={fieldId}>
      <span>{label}</span>
      <div className="field-control">
        <input id={fieldId} {...props} />
        {hint}
      </div>
    </label>
  );
}
