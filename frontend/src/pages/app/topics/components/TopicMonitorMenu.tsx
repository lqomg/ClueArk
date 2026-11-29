import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { MoreHorizontal } from 'lucide-react';
import {
  deleteMonitor,
  patchMonitorEmailPreference,
  patchMonitorNotifyPolicy,
  patchMonitorSubscription,
  unsubscribeMonitor,
} from '@/api/monitors';
import { ApiError } from '@/api/http';
import { Button, Switch, useConfirm } from '@/components/ui';
import { cn } from '@/lib/cn';
import { toast } from '@/stores/useToastStore';
import { useMonitorWorkspaceStore } from '@/stores/monitorWorkspaceStore';
import type { Monitor, MonitorNotifyPolicy } from '@/types/models';

const POLICY_ORDER: MonitorNotifyPolicy[] = ['all', 'important', 'off'];

type Props = {
  monitor: Monitor;
  onMonitorChange: (next: Monitor) => void;
};

export function TopicMonitorMenu({ monitor, onMonitorChange }: Props) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { confirm } = useConfirm();
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  const isOfficial = Boolean(monitor.isOfficial);
  const notifyPolicy: MonitorNotifyPolicy = monitor.notifyPolicy ?? 'important';
  const muted = Boolean(monitor.subscriptionMuted);
  const pushOnUpdate = Boolean(monitor.subscriptionPushOnDevelopmentUpdate);
  const emailOnUpdate = isOfficial
    ? Boolean(monitor.subscriptionEmailOnDevelopmentUpdate)
    : Boolean(monitor.emailOnDevelopmentUpdate);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  async function handleChangeNotifyPolicy(next: MonitorNotifyPolicy) {
    if (isOfficial || saving || next === notifyPolicy) return;
    setSaving(true);
    try {
      onMonitorChange(await patchMonitorNotifyPolicy(monitor.id, next));
      toast.success(t('monitors.settingsSavedHint'));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t('monitors.notifyPolicy.saveFailed'));
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleMute(nextMuted: boolean) {
    if (!isOfficial || saving) return;
    setSaving(true);
    try {
      const updated = await patchMonitorSubscription(monitor.id, { muted: nextMuted });
      onMonitorChange({
        ...monitor,
        subscriptionMuted: updated.muted,
        subscriptionPushOnDevelopmentUpdate:
          updated.pushOnDevelopmentUpdate ?? monitor.subscriptionPushOnDevelopmentUpdate,
        subscriptionEmailOnDevelopmentUpdate:
          updated.emailOnDevelopmentUpdate ?? monitor.subscriptionEmailOnDevelopmentUpdate,
      });
      toast.success(t('monitors.settingsSavedHint'));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t('monitors.official.muteFailed'));
    } finally {
      setSaving(false);
    }
  }

  async function handleTogglePush(next: boolean) {
    if (!isOfficial || saving) return;
    setSaving(true);
    try {
      const updated = await patchMonitorSubscription(monitor.id, {
        pushOnDevelopmentUpdate: next,
      });
      onMonitorChange({
        ...monitor,
        subscriptionMuted: updated.muted ?? monitor.subscriptionMuted,
        subscriptionPushOnDevelopmentUpdate: updated.pushOnDevelopmentUpdate,
        subscriptionEmailOnDevelopmentUpdate:
          updated.emailOnDevelopmentUpdate ?? monitor.subscriptionEmailOnDevelopmentUpdate,
      });
      toast.success(t('monitors.settingsSavedHint'));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t('monitors.pushOnUpdate.saveFailed'));
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleEmail(next: boolean) {
    if (saving) return;
    setSaving(true);
    try {
      if (isOfficial) {
        const updated = await patchMonitorSubscription(monitor.id, {
          emailOnDevelopmentUpdate: next,
        });
        onMonitorChange({
          ...monitor,
          subscriptionMuted: updated.muted ?? monitor.subscriptionMuted,
          subscriptionPushOnDevelopmentUpdate:
            updated.pushOnDevelopmentUpdate ?? monitor.subscriptionPushOnDevelopmentUpdate,
          subscriptionEmailOnDevelopmentUpdate: updated.emailOnDevelopmentUpdate ?? next,
        });
      } else {
        onMonitorChange(await patchMonitorEmailPreference(monitor.id, next));
      }
      toast.success(t('monitors.settingsSavedHint'));
    } catch (e) {
      const msg = e instanceof Error ? e.message : '';
      if (e instanceof ApiError && (msg === 'email_required' || msg.includes('email_required'))) {
        toast.info(t('monitors.emailOnUpdate.emailRequired'));
        setOpen(false);
        navigate('/app/me');
      } else {
        toast.error(msg || t('monitors.emailOnUpdate.saveFailed'));
      }
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (isOfficial || saving) return;
    const ok = await confirm({
      title: t('monitors.deleteAction'),
      description: t('monitors.deleteConfirm', {
        title: monitor.title || t('topic.monitorActions'),
      }),
      confirmText: t('common.delete'),
      danger: true,
    });
    if (!ok) return;
    setSaving(true);
    setOpen(false);
    try {
      await deleteMonitor(monitor.id);
      useMonitorWorkspaceStore.getState().bumpTopicList();
      navigate('/app/home', { replace: true });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t('monitors.deleteFailed'));
      setSaving(false);
    }
  }

  async function handleUnsubscribe() {
    if (!isOfficial || saving) return;
    const ok = await confirm({
      title: t('monitors.official.unsubscribe'),
      description: t('monitors.official.unsubscribeConfirm', {
        title: monitor.title || t('topic.monitorActions'),
      }),
      confirmText: t('monitors.official.unsubscribe'),
      danger: true,
    });
    if (!ok) return;
    setSaving(true);
    setOpen(false);
    try {
      await unsubscribeMonitor(monitor.id);
      useMonitorWorkspaceStore.getState().bumpTopicList();
      navigate('/app/home', { replace: true });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t('monitors.official.unsubscribeFailed'));
      setSaving(false);
    }
  }

  return (
    <div ref={rootRef} className="relative shrink-0">
      <button
        type="button"
        aria-label={t('topic.monitorActions')}
        aria-expanded={open}
        aria-haspopup="dialog"
        title={t('topic.monitorActions')}
        className="inline-flex size-8 items-center justify-center rounded-md text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900"
        onClick={() => setOpen((prev) => !prev)}
      >
        <MoreHorizontal className="size-4" aria-hidden />
      </button>

      {open ? (
        <div
          role="dialog"
          aria-label={t('topic.monitorActions')}
          className="absolute right-0 top-full z-30 mt-1.5 w-[min(22.5rem,calc(100vw-2rem))] rounded-lg border border-neutral-200 bg-white p-3 shadow-[0_12px_40px_rgba(0,0,0,0.12)]"
        >
          {isOfficial ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[13px] font-medium text-neutral-900">
                    {t('monitors.official.mute')}
                  </p>
                  <p className="mt-0.5 text-[11px] leading-4 text-neutral-500">
                    {t('monitors.official.muteHint')}
                  </p>
                </div>
                <Switch
                  checked={muted}
                  disabled={saving}
                  onChange={(next) => void handleToggleMute(next)}
                  aria-label={t('monitors.official.mute')}
                />
              </div>
              <div className="flex items-center justify-between gap-3">
                <p className="text-[13px] text-neutral-900">{t('monitors.pushOnUpdate.label')}</p>
                <Switch
                  checked={pushOnUpdate}
                  disabled={saving || muted}
                  onChange={(next) => void handleTogglePush(next)}
                  aria-label={t('monitors.pushOnUpdate.label')}
                />
              </div>
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[13px] text-neutral-900">{t('monitors.emailOnUpdate.label')}</p>
                  <p className="mt-0.5 text-[11px] leading-4 text-neutral-500">
                    {t('monitors.emailOnUpdate.hint')}
                  </p>
                </div>
                <Switch
                  checked={emailOnUpdate}
                  disabled={saving || muted}
                  onChange={(next) => void handleToggleEmail(next)}
                  aria-label={t('monitors.emailOnUpdate.label')}
                />
              </div>
            </div>
          ) : (
            <div className="space-y-2">
              <div>
                <p className="text-[13px] font-medium text-neutral-900">
                  {t('monitors.notifyPolicy.label')}
                </p>
                <p className="mt-0.5 text-[11px] leading-4 text-neutral-500">
                  {t('monitors.notifyPolicy.hint')}
                </p>
              </div>
              <div
                className="grid grid-cols-3 gap-1 rounded-md bg-neutral-100 p-1"
                role="radiogroup"
                aria-label={t('monitors.notifyPolicy.label')}
              >
                {POLICY_ORDER.map((value) => {
                  const selected = notifyPolicy === value;
                  return (
                    <button
                      key={value}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      disabled={saving}
                      className={cn(
                        'rounded px-1.5 py-1.5 text-[12px] font-medium transition-colors',
                        selected
                          ? 'bg-white text-neutral-900 shadow-sm'
                          : 'text-neutral-600 hover:text-neutral-900',
                        'disabled:opacity-50',
                      )}
                      onClick={() => void handleChangeNotifyPolicy(value)}
                    >
                      {t(`monitors.notifyPolicy.${value}`)}
                    </button>
                  );
                })}
              </div>
              <div className="flex items-center justify-between gap-3 border-t border-neutral-100 pt-3">
                <div className="min-w-0">
                  <p className="text-[13px] text-neutral-900">{t('monitors.emailOnUpdate.label')}</p>
                  <p className="mt-0.5 text-[11px] leading-4 text-neutral-500">
                    {t('monitors.emailOnUpdate.hint')}
                  </p>
                </div>
                <Switch
                  checked={emailOnUpdate}
                  disabled={saving}
                  onChange={(next) => void handleToggleEmail(next)}
                  aria-label={t('monitors.emailOnUpdate.label')}
                />
              </div>
            </div>
          )}

          <div className="mt-3 border-t border-neutral-100 pt-2">
            {isOfficial ? (
              <Button
                type="button"
                variant="dangerGhost"
                size="sm"
                className="h-8 w-full justify-start px-1.5 text-ark-danger hover:text-ark-danger"
                disabled={saving}
                onClick={() => void handleUnsubscribe()}
              >
                {t('monitors.official.unsubscribe')}
              </Button>
            ) : (
              <Button
                type="button"
                variant="dangerGhost"
                size="sm"
                className="h-8 w-full justify-start px-1.5 text-ark-danger hover:text-ark-danger"
                disabled={saving}
                onClick={() => void handleDelete()}
              >
                {t('monitors.deleteAction')}
              </Button>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
