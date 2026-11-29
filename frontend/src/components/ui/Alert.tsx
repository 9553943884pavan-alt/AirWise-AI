import type { HTMLAttributes } from 'react';
import { cn } from './utils';

export type AlertVariant = 'info' | 'warning' | 'destructive' | 'success';

export interface AlertProps extends HTMLAttributes<HTMLDivElement> {
  variant?: AlertVariant;
}

const ALERT_CLASSES: Record<AlertVariant, string> = {
  info: 'border-sky-200 bg-sky-50 text-slate-900',
  warning: 'border-amber-300 bg-amber-50 text-slate-900',
  destructive: 'border-red-300 bg-red-50 text-slate-900',
  success: 'border-emerald-200 bg-emerald-50 text-slate-900',
};

export function Alert({
  className,
  variant = 'info',
  role = 'status',
  ...props
}: AlertProps) {
  return (
    <div
      role={role}
      className={cn(
        'flex items-start gap-3 rounded-xl border p-4 text-sm leading-relaxed',
        ALERT_CLASSES[variant],
        className,
      )}
      {...props}
    />
  );
}

export function AlertTitle({
  className,
  children,
  ...props
}: HTMLAttributes<HTMLParagraphElement>) {
  return (
    <p
      className={cn('font-semibold text-slate-900 leading-snug', className)}
      {...props}
    >
      {children}
    </p>
  );
}

export function AlertDescription({
  className,
  ...props
}: HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn('text-sm text-slate-700', className)} {...props} />
  );
}
