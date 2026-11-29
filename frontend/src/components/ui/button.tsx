import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { cn } from '@/lib/cn';

export type ButtonVariant =
  | 'primary'
  | 'secondary'
  | 'outline'
  | 'outlineSoft'
  | 'accent'
  | 'ghost'
  | 'link'
  | 'dangerGhost';
export type ButtonSize = 'xs' | 'sm' | 'md' | 'lg';

const variantClasses: Record<ButtonVariant, string> = {
  primary:
    'btn-primary inline-flex items-center justify-center gap-2 rounded-md font-semibold relative disabled:opacity-40',
  secondary:
    'inline-flex items-center justify-center rounded-md border border-dashed border-ark-border/50 bg-ark-surface/80 text-ark-text hover:bg-ark-surface disabled:opacity-50',
  outline:
    'inline-flex items-center justify-center rounded-md border border-ark-border/40 font-medium text-ark-text transition hover:border-ark-text/50 disabled:opacity-40',
  outlineSoft:
    'inline-flex items-center justify-center rounded-md border border-ark-border/30 text-sm text-ark-muted transition hover:bg-ark-surface-high/40 disabled:opacity-40',
  accent:
    'inline-flex h-9 items-center justify-center gap-2 rounded-md tex-leather-dark text-xs font-semibold text-ark-gold transition hover:brightness-110 disabled:opacity-50',
  ghost:
    'inline-flex items-center justify-center rounded-md border border-ark-border/30 text-xs font-semibold text-ark-text transition hover:border-ark-text/40 disabled:opacity-50',
  link: 'inline-flex items-center justify-center font-semibold text-ark-text underline-offset-4 hover:underline disabled:opacity-50',
  dangerGhost:
    'inline-flex items-center justify-center text-xs text-ark-muted underline-offset-2 hover:text-ark-danger hover:underline disabled:opacity-50',
};

const sizeClasses: Record<ButtonSize, string> = {
  xs: 'px-3 py-1.5 text-xs',
  sm: 'px-3 py-1.5 text-xs',
  md: 'px-4 py-2 text-sm',
  lg: 'px-5 py-2.5 text-sm',
};

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  children?: ReactNode;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { className, variant = 'outline', size = 'sm', type = 'button', ...props },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      className={cn(
        variantClasses[variant],
        variant !== 'link' && variant !== 'dangerGhost' && sizeClasses[size],
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ark-gold/50 focus-visible:ring-offset-2 focus-visible:ring-offset-ark-bg',
        className,
      )}
      {...props}
    />
  );
});
