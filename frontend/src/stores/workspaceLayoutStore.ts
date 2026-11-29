import { create } from 'zustand';
import { WORKSPACE_LAYOUT_STORAGE_KEY } from '@/workspace/constants';
import type { WorkspaceLayoutSnapshot } from '@/workspace/types';
import { hasCapability } from '@/platform/capabilities';

function defaultSnapshot(): WorkspaceLayoutSnapshot {
  return {
    navCollapsed: false,
    restoreOnLaunch: true,
  };
}

function readLocalSnapshot(): WorkspaceLayoutSnapshot {
  if (typeof localStorage === 'undefined') return defaultSnapshot();
  try {
    const raw = localStorage.getItem(WORKSPACE_LAYOUT_STORAGE_KEY);
    if (!raw) return defaultSnapshot();
    const parsed = JSON.parse(raw) as Partial<WorkspaceLayoutSnapshot>;
    return {
      navCollapsed: Boolean(parsed.navCollapsed),
      restoreOnLaunch: parsed.restoreOnLaunch !== false,
    };
  } catch {
    return defaultSnapshot();
  }
}

function writeLocalSnapshot(snapshot: WorkspaceLayoutSnapshot): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(WORKSPACE_LAYOUT_STORAGE_KEY, JSON.stringify(snapshot));
  } catch {
    /* quota / private mode */
  }
}

async function persistNative(snapshot: WorkspaceLayoutSnapshot): Promise<void> {
  if (!hasCapability('workspacePersistence')) return;
  try {
    const { load } = await import('@tauri-apps/plugin-store');
    const store = await load('clueark-desktop.dat', { autoSave: true, defaults: {} });
    await store.set(WORKSPACE_LAYOUT_STORAGE_KEY, snapshot);
    await store.save();
  } catch {
    /* ignore */
  }
}

async function hydrateNative(): Promise<WorkspaceLayoutSnapshot | null> {
  if (!hasCapability('workspacePersistence')) return null;
  try {
    const { load } = await import('@tauri-apps/plugin-store');
    const store = await load('clueark-desktop.dat', { autoSave: true, defaults: {} });
    const value = await store.get<WorkspaceLayoutSnapshot>(WORKSPACE_LAYOUT_STORAGE_KEY);
    return value ?? null;
  } catch {
    return null;
  }
}

type WorkspaceLayoutState = WorkspaceLayoutSnapshot & {
  hydrated: boolean;
  hydrate: () => Promise<void>;
  setNavCollapsed: (v: boolean) => void;
  toggleNavCollapsed: () => void;
  setRestoreOnLaunch: (v: boolean) => void;
};

function persist(state: WorkspaceLayoutSnapshot): void {
  writeLocalSnapshot(state);
  void persistNative(state);
}

export const useWorkspaceLayoutStore = create<WorkspaceLayoutState>((set, get) => ({
  ...readLocalSnapshot(),
  hydrated: false,
  hydrate: async () => {
    const native = await hydrateNative();
    if (native) {
      const next = {
        ...defaultSnapshot(),
        navCollapsed: Boolean(native.navCollapsed),
        restoreOnLaunch: native.restoreOnLaunch !== false,
      };
      writeLocalSnapshot(next);
      set({ ...next, hydrated: true });
      return;
    }
    set({ hydrated: true });
  },
  setNavCollapsed: (v) => {
    set({ navCollapsed: v });
    persist(get());
  },
  toggleNavCollapsed: () => {
    set((s) => ({ navCollapsed: !s.navCollapsed }));
    persist(get());
  },
  setRestoreOnLaunch: (v) => {
    set({ restoreOnLaunch: v });
    persist(get());
  },
}));
