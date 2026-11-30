import { ArrowLeft } from 'lucide-react';
import { Link } from 'react-router-dom';
import { cn } from '@/lib/cn';

function Bone({ className }: { className?: string }) {
  return <div className={cn('animate-pulse rounded bg-neutral-100', className)} aria-hidden />;
}

/** Topic overview skeleton: keep back + max-width, avoid white flash */
export function TopicOverviewSkeleton({
  backTo = '/app/home',
  backLabel,
}: {
  backTo?: string;
  backLabel: string;
}) {
  return (
    <div className="flex min-h-0 flex-1 flex-col bg-white" aria-busy="true">
      <header className="border-b border-neutral-200 px-5 py-4 sm:px-8">
        <Link
          to={backTo}
          className="inline-flex items-center gap-2 text-[13px] text-neutral-500 hover:text-neutral-900"
        >
          <ArrowLeft className="size-4" aria-hidden />
          {backLabel}
        </Link>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-3xl px-5 pb-16 sm:px-8">
          <div className="space-y-4 border-b border-neutral-200 py-6">
            <Bone className="h-8 w-[70%]" />
            <Bone className="h-4 w-40" />
            <Bone className="h-4 w-full max-w-xl" />
            <div className="flex gap-2 pt-1">
              <Bone className="h-7 w-20 rounded-full" />
              <Bone className="h-7 w-20 rounded-full" />
            </div>
          </div>
          <div className="mt-6 space-y-3 pt-1">
            <Bone className="h-5 w-28" />
            <Bone className="h-24 w-full" />
            <Bone className="h-24 w-full" />
            <Bone className="h-24 w-full" />
          </div>
        </div>
      </div>
    </div>
  );
}

/** Development/evidence read skeleton: back in header, body pulse */
export function TopicArticleSkeleton({
  backTo,
  backLabel,
}: {
  backTo: string;
  backLabel: string;
}) {
  return (
    <div className="min-h-0 flex-1 overflow-y-auto bg-white" aria-busy="true">
      <div className="mx-auto w-full max-w-3xl px-5 pb-16 sm:px-8">
        <header className="flex items-center gap-3 border-b border-neutral-200 py-4">
          <Link
            to={backTo}
            className="inline-flex min-w-0 items-center gap-2 text-[13px] text-neutral-500 hover:text-neutral-900"
          >
            <ArrowLeft className="size-4 shrink-0" aria-hidden />
            <span className="truncate">{backLabel}</span>
          </Link>
        </header>
        <article className="space-y-4 py-8">
          <Bone className="h-4 w-36" />
          <Bone className="h-10 w-[92%]" />
          <Bone className="h-4 w-48" />
          <Bone className="mt-2 h-28 w-full" />
          <Bone className="h-4 w-full" />
          <Bone className="h-4 w-[88%]" />
          <Bone className="h-4 w-[70%]" />
          <div className="space-y-3 pt-6">
            <Bone className="h-5 w-24" />
            <Bone className="h-20 w-full" />
            <Bone className="h-20 w-full" />
          </div>
        </article>
      </div>
    </div>
  );
}
