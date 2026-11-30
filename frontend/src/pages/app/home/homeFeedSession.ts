import type {
  HomeFeedDutyReport,
  HomeFeedItem,
  HomeFeedStreamTab,
  HomeFeedTab,
  MorningBriefingResponse,
} from '@/types/models';

export type HomeTabCache = {
  items: HomeFeedItem[];
  nextCursor: string | null;
  hasMore: boolean;
  loaded: boolean;
};

export const EMPTY_HOME_TAB_CACHE: HomeTabCache = {
  items: [],
  nextCursor: null,
  hasMore: false,
  loaded: false,
};

export type HomeBriefingCache = {
  data: MorningBriefingResponse | null;
  loaded: boolean;
};

export const EMPTY_HOME_BRIEFING_CACHE: HomeBriefingCache = {
  data: null,
  loaded: false,
};

type HomeFeedSession = {
  tab: HomeFeedTab;
  cache: Record<HomeFeedStreamTab, HomeTabCache>;
  briefing: HomeBriefingCache;
  readableMonitorCount: number;
  dutyReport: HomeFeedDutyReport | null;
  defaultTabResolved: boolean;
};

/** Keep home list after route unmount; avoid skeleton flash on back */
let session: HomeFeedSession | null = null;

export function readHomeFeedSession(): HomeFeedSession | null {
  return session;
}

export function writeHomeFeedSession(next: HomeFeedSession): void {
  session = next;
}

export function clearHomeFeedSession(): void {
  session = null;
}
