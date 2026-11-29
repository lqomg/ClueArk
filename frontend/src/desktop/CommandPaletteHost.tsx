import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { Search } from 'lucide-react';
import {
  getCommands,
  runCommand,
  subscribeCommands,
  type AppCommand,
} from '@/desktop/commandRegistry';
import { useCommandPaletteStore } from '@/desktop/commandPaletteStore';
import { cn } from '@/lib/cn';

export function CommandPaletteHost() {
  const { t } = useTranslation();
  const open = useCommandPaletteStore((s) => s.open);
  const query = useCommandPaletteStore((s) => s.query);
  const setQuery = useCommandPaletteStore((s) => s.setQuery);
  const closePalette = useCommandPaletteStore((s) => s.closePalette);
  const [cmds, setCmds] = useState<AppCommand[]>(() => getCommands());
  const [active, setActive] = useState(0);

  useEffect(() => subscribeCommands(() => setCmds(getCommands())), []);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        closePalette();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, closePalette]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = cmds.filter((c) => c.id !== 'palette.toggle');
    if (!q) return list;
    return list.filter((c) => {
      const label = t(c.labelKey as never).toLowerCase();
      return label.includes(q) || c.id.includes(q);
    });
  }, [cmds, query, t]);

  useEffect(() => {
    setActive(0);
  }, [query, open]);

  if (!open || typeof document === 'undefined') return null;

  function run(cmd: AppCommand) {
    closePalette();
    runCommand(cmd.id);
  }

  return createPortal(
    <div className="fixed inset-0 z-[200] flex items-start justify-center bg-black/55 px-4 pt-[12vh]">
      <button type="button" className="absolute inset-0 cursor-default" aria-label={t('common.close')} onClick={closePalette} />
      <div
        role="dialog"
        aria-modal
        aria-label={t('workspace.cmd.palette')}
        className="relative z-10 w-full max-w-lg overflow-hidden rounded-md border border-ark-border/40 bg-ark-surface shadow-2xl"
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') {
            e.preventDefault();
            setActive((i) => Math.min(filtered.length - 1, i + 1));
          } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            setActive((i) => Math.max(0, i - 1));
          } else if (e.key === 'Enter') {
            e.preventDefault();
            const cmd = filtered[active];
            if (cmd) run(cmd);
          }
        }}
      >
        <div className="flex items-center gap-2 border-b border-ark-border/30 px-3 py-2.5">
          <Search className="size-4 shrink-0 text-ark-muted" strokeWidth={2} aria-hidden />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('workspace.cmd.placeholder')}
            className="min-w-0 flex-1 bg-transparent text-sm text-ark-text outline-none placeholder:text-ark-muted/70"
          />
          <kbd className="hidden rounded border border-ark-border/40 px-1.5 py-0.5 font-mono text-[10px] text-ark-muted sm:inline">
            Esc
          </kbd>
        </div>
        <ul className="max-h-72 overflow-y-auto py-1">
          {filtered.length === 0 ? (
            <li className="px-3 py-6 text-center text-xs text-ark-muted">{t('workspace.cmd.empty')}</li>
          ) : (
            filtered.map((cmd, i) => (
              <li key={cmd.id}>
                <button
                  type="button"
                  className={cn(
                    'flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-sm transition',
                    i === active ? 'bg-ark-accent/12 text-ark-accent' : 'text-ark-text hover:bg-ark-surface-high/50',
                  )}
                  onMouseEnter={() => setActive(i)}
                  onClick={() => run(cmd)}
                >
                  <span>{t(cmd.labelKey as never)}</span>
                  {cmd.shortcutLabel ? (
                    <span className="shrink-0 font-mono text-[10px] text-ark-muted">{cmd.shortcutLabel}</span>
                  ) : null}
                </button>
              </li>
            ))
          )}
        </ul>
      </div>
    </div>,
    document.body,
  );
}
