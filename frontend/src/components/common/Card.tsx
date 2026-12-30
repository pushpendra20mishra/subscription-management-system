import { cx } from '@/helpers/class-names';
import type { CardProps } from '@/types/components';

export function Card({ title, action, className = '', children, ...props }: CardProps) {
  return (
    <section className={cx('card', 'card-padded', className)} {...props}>
      {title || action ? (
        <header className="card-header">
          {title ? <h2>{title}</h2> : <span />}
          {action}
        </header>
      ) : null}
      {children}
    </section>
  );
}
