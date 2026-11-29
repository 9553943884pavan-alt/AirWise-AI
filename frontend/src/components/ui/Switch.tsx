import * as SwitchPrimitive from '@radix-ui/react-switch';
import type { ComponentPropsWithoutRef } from 'react';
import { cn } from './utils';

export function Switch({
  className,
  ...props
}: ComponentPropsWithoutRef<typeof SwitchPrimitive.Root>) {
  return (
    <SwitchPrimitive.Root
      className={cn(
        'group relative inline-flex h-[44px] w-[60px] shrink-0 items-center justify-center rounded-full p-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0369A1] disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer',
        className,
      )}
      {...props}
    >
      <span
        aria-hidden="true"
        className="flex h-6 w-11 items-center rounded-full border border-slate-300 bg-slate-200 p-0.5 transition-colors duration-150 group-data-[state=checked]:border-[#0369A1] group-data-[state=checked]:bg-[#0369A1]"
      >
        <SwitchPrimitive.Thumb className="block h-5 w-5 rounded-full bg-white shadow-xs transition-transform duration-150 translate-x-0 data-[state=checked]:translate-x-5" />
      </span>
    </SwitchPrimitive.Root>
  );
}
