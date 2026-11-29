export interface MonitorTopicScope {
  focus: string[];
  exclude: string[];
  notes: string;
}

export const EMPTY_MONITOR_TOPIC_SCOPE: MonitorTopicScope = {
  focus: [],
  exclude: [],
  notes: '',
};
