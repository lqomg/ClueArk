import { Info } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { WebTranslationKey } from '@/i18n/locales/en';
import type { MonitorCreateHint } from '@/types/models';
import { cn } from '@/lib/cn';

const HINT_I18N: Record<MonitorCreateHint, WebTranslationKey> = {
  topic_may_be_narrow: 'monitors.createHint.topicMayBeNarrow',
  coverage_weak: 'monitors.createHint.coverageWeak',
};

/**
 * Creation hints (not errors): narrow topic, weak source coverage.
 * Unknown hints (newer backend) ignored; no render when field missing.
 */
export function MonitorCreateHints({
  hints,
  className,
}: {
  hints?: MonitorCreateHint[] | null;
  className?: string;
}) {
  const { t } = useTranslation();
  const known = (hints ?? []).filter((h): h is MonitorCreateHint => h in HINT_I18N);
  if (!known.length) return null;
  return (
    <div className={cn('space-y-1.5', className)} role="status">
      {known.map((hint) => (
        <p
          key={hint}
          className="flex items-start gap-1.5 text-[11px] leading-relaxed text-ark-muted"
        >
          <Info className="mt-0.5 size-3 shrink-0" strokeWidth={2} aria-hidden />
          <span>{t(HINT_I18N[hint])}</span>
        </p>
      ))}
    </div>
  );
}
