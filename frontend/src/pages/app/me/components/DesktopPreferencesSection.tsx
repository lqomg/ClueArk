import type { ReactNode } from 'react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Command, MonitorSmartphone, Power } from 'lucide-react';
import { Switch } from '@/components/ui';
import {
  getDesktopAutostartPreference,
  setDesktopAutostartPreference,
} from '@/desktop/tauriBridge';
import { useCommandPaletteStore } from '@/desktop/commandPaletteStore';
import { useWorkspaceLayoutStore } from '@/stores/workspaceLayoutStore';
import { useExperienceShell } from '@/hooks/useExperienceShell';
import { hasCapability } from '@/platform/capabilities';
import { isTauri } from '@/lib/platform';

function PrefRow({
  icon,
  title,
  hint,
  control,
}: {
  icon: ReactNode;
  title: string;
  hint: string;
  control: ReactNode;
}) {
  return (
    <div className="flex items-start justify-between gap-4 px-4 py-3.5 sm:px-5">
      <div className="flex min-w-0 flex-1 gap-3">
        <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-md border border-ark-border/30 bg-ark-surface-high/50 text-ark-muted">
          {icon}
        </span>
        <div className="min-w-0">
          <p className="text-sm font-medium text-ark-text">{title}</p>
          <p className="mt-1 text-xs leading-relaxed text-ark-muted">{hint}</p>
        </div>
      </div>
      <div className="shrink-0 pt-0.5">{control}</div>
    </div>
  );
}

export function DesktopPreferencesSection({ embedded = false }: { embedded?: boolean }) {
  const { t } = useTranslation();
  const shell = useExperienceShell();
  const [autostart, setAutostart] = useState(true);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const restoreOnLaunch = useWorkspaceLayoutStore((s) => s.restoreOnLaunch);
  const setRestoreOnLaunch = useWorkspaceLayoutStore((s) => s.setRestoreOnLaunch);
  const openPalette = useCommandPaletteStore((s) => s.openPalette);
  const showAutostart = isTauri() && hasCapability('autostart');
  const showCommandPalette = shell === 'desktop';

  useEffect(() => {
    if (!showAutostart) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const pref = await getDesktopAutostartPreference();
        if (!cancelled) setAutostart(pref);
      } catch {
        if (!cancelled) setAutostart(true);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [showAutostart]);

  async function onAutostartChange(next: boolean) {
    setSaving(true);
    setErr(null);
    const prev = autostart;
    setAutostart(next);
    try {
      const ok = await setDesktopAutostartPreference(next);
      if (!ok) throw new Error('autostart_failed');
    } catch {
      setAutostart(prev);
      setErr(t('profile.desktopAutostartFailed'));
    } finally {
      setSaving(false);
    }
  }

  const rows = (
    <div className={embedded ? 'divide-y divide-neutral-100' : 'divide-y divide-ark-border/15'}>
      <PrefRow
        icon={<MonitorSmartphone className="size-4" aria-hidden />}
        title={t('workspace.restoreLayout')}
        hint={t('workspace.restoreLayoutHint')}
        control={
          <Switch
            checked={restoreOnLaunch}
            onChange={(v) => setRestoreOnLaunch(v)}
            aria-label={t('workspace.restoreLayout')}
          />
        }
      />

      {showAutostart ? (
        <PrefRow
          icon={<Power className="size-4" aria-hidden />}
          title={t('profile.desktopAutostart')}
          hint={
            err
              ? `${t('profile.desktopAutostartHint')} ${err}`
              : t('profile.desktopAutostartHint')
          }
          control={
            <Switch
              checked={autostart}
              disabled={loading || saving}
              onChange={(v) => void onAutostartChange(v)}
              aria-label={t('profile.desktopAutostart')}
            />
          }
        />
      ) : null}

      {showCommandPalette ? (
        <PrefRow
          icon={<Command className="size-4" aria-hidden />}
          title={t('workspace.openCommandPalette')}
          hint="Ctrl+K / ⌘K"
          control={
            <button
              type="button"
              className="shrink-0 rounded-full border border-neutral-200 bg-white px-3 py-1.5 text-xs text-neutral-800 transition hover:border-neutral-400"
              onClick={() => openPalette()}
            >
              {t('workspace.cmd.palette')}
            </button>
          }
        />
      ) : null}
    </div>
  );

  if (embedded) {
    return (
      <div className="mx-auto max-w-xl">
        <p className="mb-4 text-[13px] leading-relaxed text-neutral-500">{t('profile.desktopHint')}</p>
        <div className="overflow-hidden rounded-xl border border-neutral-100">{rows}</div>
      </div>
    );
  }

  return (
    <section className="terminal-panel overflow-hidden rounded-md border-ark-border/30">
      <header className="flex items-start gap-3 border-b border-ark-border/20 bg-ark-surface-high/40 px-4 py-3.5 sm:px-5">
        <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-md tex-leather text-ark-on-accent">
          <MonitorSmartphone className="size-4" strokeWidth={2} aria-hidden />
        </span>
        <div className="min-w-0">
          <h2 className="text-sm font-semibold tracking-tight text-ark-text">
            {t('profile.desktopSection')}
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-ark-muted">{t('profile.desktopHint')}</p>
        </div>
      </header>
      {rows}
    </section>
  );
}
