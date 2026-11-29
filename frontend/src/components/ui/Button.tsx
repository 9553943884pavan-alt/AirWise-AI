import { forwardRef, type ButtonHTMLAttributes } from 'react';
import { cn } from './utils';

export type ButtonVariant =
  | 'primary'
  | 'secondary'
  | 'outline'
  | 'ghost'
  | 'destructive';

export type ButtonSize = 'default' | 'sm' | 'lg' | 'icon';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    'bg-[#0369A1] text-white hover:bg-[#075985] border border-transparent shadow-xs',
  secondary:
    'bg-slate-100 text-slate-900 hover:bg-slate-200 border border-slate-200',
  outline:
    'bg-white text-slate-900 border border-slate-300 hover:bg-slate-50',
  ghost:
    'bg-transparent text-slate-700 hover:bg-slate-100 border border-transparent',
  destructive:
    'bg-red-700 text-white hover:bg-red-800 border border-transparent shadow-xs',
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  default: 'min-h-[44px] min-w-[44px] px-4 py-2 text-sm',
  sm: 'min-h-[44px] min-w-[44px] px-3 py-1.5 text-sm',
  lg: 'min-h-[48px] min-w-[48px] px-6 py-2.5 text-base',
  icon: 'min-h-[44px] min-w-[44px] p-2',
};

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      className,
      variant = 'primary',
      size = 'default',
      type = 'button',
      ...props
    },
    ref,
  ) => {
    return (
      <button
        ref={ref}
        type={type}
        className={cn(
          'inline-flex items-center justify-center gap-2 rounded-lg font-medium transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0369A1] disabled:pointer-events-none disabled:opacity-50 cursor-pointer',
          VARIANT_CLASSES[variant],
          SIZE_CLASSES[size],
          className,
        )}
        {...props}
      />
    );
  },
);
Button.displayName = 'Button';
