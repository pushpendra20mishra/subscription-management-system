import { cx } from '@/helpers/class-names';
import type { ButtonProps } from '@/types/components';

export function Button({
  variant = 'primary',
  block = false,
  className = '',
  children,
  type = 'button',
  ...props
}: ButtonProps) {
  return (
    <button type={type} className={cx('btn', `btn-${variant}`, block && 'btn-block', className)} {...props}>
      {children}
    </button>
  );
}
