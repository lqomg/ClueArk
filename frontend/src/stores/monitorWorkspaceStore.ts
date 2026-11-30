import { create } from 'zustand';

type MonitorWorkspaceState = {
  /** 专题增删后递增，驱动侧栏等列表重拉 */
  topicListEpoch: number;
  bumpTopicList: () => void;
};

export const useMonitorWorkspaceStore = create<MonitorWorkspaceState>((set) => ({
  topicListEpoch: 0,
  bumpTopicList: () => set((s) => ({ topicListEpoch: s.topicListEpoch + 1 })),
}));
