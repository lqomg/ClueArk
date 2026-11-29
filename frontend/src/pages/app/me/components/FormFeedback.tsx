import { cn } from '@/lib/cn';

export function FormFeedback({ type, message }: { type: 'error' | 'success'; message: string }) {
  return (
    <div
      role={type === 'error' ? 'alert' : 'status'}
      className={cn(
        'rounded-lg border px-3 py-2 text-sm',
        type === 'error'
          ? 'border-ark-danger/30 bg-ark-danger/10 text-ark-danger'
          : 'border-ark-green-text/30 bg-ark-green-tint/70 text-ark-green-text',
      )}
    >
      {message}
    </div>
  );
}
