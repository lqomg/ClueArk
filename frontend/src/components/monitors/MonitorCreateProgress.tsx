import { Loader2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import {
  MONITOR_CREATE_STEPS,
  type MonitorCreateStepId,
} from '@/lib/monitorCreateFlow';

const STEP_I18N: Record<(typeof MONITOR_CREATE_STEPS)[number], string> = {
  understand: 'monitors.createProgress.stepUnderstand',
  describe: 'monitors.createProgress.stepDescribe',
  sources: 'monitors.createProgress.stepSources',
  embedding: 'monitors.createProgress.stepIndex',
  saving: 'monitors.createProgress.stepSave',
  backfill: 'monitors.createProgress.stepBackfill',
  bootstrap: 'monitors.createProgress.stepBootstrap',
};

/** Inline progress on detail page during create pipeline */
export function MonitorCreateLoadingBanner({
  createStep,
  createStatus,
}: {
  createStep?: MonitorCreateStepId | null;
  createStatus?: string | null;
}) {
  const { t } = useTranslation();

  if (createStatus !== 'processing') return null;

  let hint = t('monitors.initializingIntel');
  if (createStep && createStep !== 'done' && createStep in STEP_I18N) {
    hint = t(STEP_I18N[createStep as keyof typeof STEP_I18N]);
  }

  return (
    <div className="terminal-panel flex items-center gap-3 rounded-md px-4 py-3">
      <Loader2 className="size-4 shrink-0 animate-spin text-ark-text" />
      <p className="text-sm text-ark-muted">{hint}</p>
    </div>
  );
}
