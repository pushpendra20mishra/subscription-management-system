import type { BadgeProps } from '@/types/components';

export function Badge({ tone = 'success', children }: BadgeProps) {
  return <span className={`badge badge-${tone}`}>{children}</span>;
}
