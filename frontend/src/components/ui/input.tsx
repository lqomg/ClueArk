import { forwardRef, type InputHTMLAttributes } from 'react';
import { cn } from '@/lib/cn';

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  /** Monospace (URLs, etc.) */
  mono?: boolean;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input({ className, mono, ...props }, ref) {
  return (
    <input
      ref={ref}
      className={cn(
        'box-border w-full rounded-md border border-ark-border/35 bg-ark-surface px-3 py-2.5 text-sm text-ark-text outline-none transition placeholder:text-ark-muted/70 focus:border-ark-accent/60 focus:ring-1 focus:ring-ark-accent/25 disabled:opacity-50',
        mono && 'tabular-nums text-xs',
        className,
      )}
      {...props}
    />
  );
});
