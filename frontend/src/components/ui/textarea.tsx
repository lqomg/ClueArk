import { forwardRef, type TextareaHTMLAttributes } from 'react';
import { cn } from '@/lib/cn';

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(
  function Textarea({ className, ...props }, ref) {
    return (
      <textarea
        ref={ref}
        className={cn(
          'box-border w-full rounded-md border border-ark-border/35 bg-ark-surface px-3 py-3 text-sm text-ark-text outline-none transition focus:border-ark-accent/60 focus:ring-1 focus:ring-ark-accent/25 disabled:opacity-50',
          className,
        )}
        {...props}
      />
    );
  },
);
