import type { HTMLAttributes } from 'react';
import { cn } from './utils';

export type BadgeVariant =
  | 'default'
  | 'secondary'
  | 'outline'
  | 'info'
  | 'warning'
  | 'destructive'
  | 'success';

export interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  variant?: BadgeVariant;
}

const BADGE_CLASSES: Record<BadgeVariant, string> = {
  default: 'bg-slate-900 text-white border-transparent',
  secondary: 'bg-slate-100 text-slate-800 border-slate-200',
  outline: 'bg-white text-slate-800 border-slate-300',
  info: 'bg-sky-50 text-sky-900 border-sky-200',
  warning: 'bg-amber-50 text-amber-950 border-amber-300',
  destructive: 'bg-red-50 text-red-900 border-red-300',
  success: 'bg-emerald-50 text-emerald-950 border-emerald-200',
};

export function Badge({
  className,
  variant = 'secondary',
  ...props
}: BadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium leading-5',
        BADGE_CLASSES[variant],
        className,
      )}
      {...props}
    />
  );
}
