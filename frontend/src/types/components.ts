import type { ButtonHTMLAttributes, HTMLAttributes, InputHTMLAttributes, ReactNode } from 'react';

export type BadgeTone = 'success' | 'danger';
export type ButtonVariant = 'primary' | 'secondary' | 'danger' | 'danger-outline';

export interface BadgeProps {
  tone?: BadgeTone;
  children: ReactNode;
}

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  block?: boolean;
}

export interface CardProps extends HTMLAttributes<HTMLElement> {
  title?: string;
  action?: ReactNode;
}

export interface ModalProps {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
}

export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
}

export interface SegmentedControlProps<T extends string> {
  value: T;
  options: Array<SegmentedOption<T>>;
  disabled?: boolean;
  onChange: (value: T) => void;
}

export interface TextFieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  hint?: ReactNode;
}

export interface PageHeaderProps {
  currentDate: string;
}

export type PageTab = 'subscription' | 'plans' | 'invoices' | 'simulation';

export interface PageTabsProps {
  value: PageTab;
  onChange: (tab: PageTab) => void;
}
