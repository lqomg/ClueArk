import { forwardRef, type ButtonHTMLAttributes } from 'react';
import { cn } from '@/lib/cn';

export interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {}

/** Square tap target for icons/close */
export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton(
  { className, type = 'button', ...props },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      className={cn(
        'inline-flex items-center justify-center rounded-md p-1 text-ark-muted transition hover:bg-ark-surface-high/60 hover:text-ark-text disabled:opacity-50',
        className,
      )}
      {...props}
    />
  );
});
