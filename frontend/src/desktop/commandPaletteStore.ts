import { create } from 'zustand';

type CommandPaletteState = {
  open: boolean;
  query: string;
  openPalette: () => void;
  closePalette: () => void;
  toggle: () => void;
  setQuery: (q: string) => void;
};

export const useCommandPaletteStore = create<CommandPaletteState>((set) => ({
  open: false,
  query: '',
  openPalette: () => set({ open: true, query: '' }),
  closePalette: () => set({ open: false, query: '' }),
  toggle: () => set((s) => ({ open: !s.open, query: s.open ? '' : s.query })),
  setQuery: (query) => set({ query }),
}));
