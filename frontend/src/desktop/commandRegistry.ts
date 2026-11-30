export type AppCommandId =
  | 'palette.toggle'
  | 'nav.home'
  | 'nav.notifications'
  | 'nav.me'
  | 'workspace.toggleNav';

export type AppCommand = {
  id: AppCommandId;
  /** i18n key */
  labelKey: string;
  /** Shortcut label for display, e.g. ⌘K / Ctrl+K */
  shortcutLabel?: string;
  /** Match chord: lowercase key with ctrl/meta */
  chord?: { key: string; mod?: boolean; shift?: boolean };
  run: () => void;
};

type Listener = () => void;

const commands = new Map<AppCommandId, AppCommand>();
const listeners = new Set<Listener>();

function emit(): void {
  for (const l of listeners) l();
}

export function registerCommand(cmd: AppCommand): () => void {
  commands.set(cmd.id, cmd);
  emit();
  return () => {
    if (commands.get(cmd.id) === cmd) {
      commands.delete(cmd.id);
      emit();
    }
  };
}

export function getCommands(): AppCommand[] {
  return Array.from(commands.values());
}

export function runCommand(id: AppCommandId): boolean {
  const cmd = commands.get(id);
  if (!cmd) return false;
  cmd.run();
  return true;
}

export function subscribeCommands(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function matchCommandChord(
  e: KeyboardEvent,
  cmd: AppCommand,
): boolean {
  if (!cmd.chord) return false;
  const mod = e.metaKey || e.ctrlKey;
  if (Boolean(cmd.chord.mod) !== mod) return false;
  if (Boolean(cmd.chord.shift) !== e.shiftKey) return false;
  return e.key.toLowerCase() === cmd.chord.key.toLowerCase();
}
