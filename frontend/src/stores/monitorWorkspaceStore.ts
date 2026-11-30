import { create } from 'zustand';

type MonitorWorkspaceState = {
  /** Increment after topic add/remove to refresh sidebar lists */
  topicListEpoch: number;
  bumpTopicList: () => void;
};

export const useMonitorWorkspaceStore = create<MonitorWorkspaceState>((set) => ({
  topicListEpoch: 0,
  bumpTopicList: () => set((s) => ({ topicListEpoch: s.topicListEpoch + 1 })),
}));
