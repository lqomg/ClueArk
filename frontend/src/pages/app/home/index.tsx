import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { getHomeFeed, getMorningBriefing } from '@/api/developments';
import type {
  HomeFeedDutyReport,
  HomeFeedResponse,
  HomeFeedStreamTab,
  HomeFeedTab,
  MorningBriefingResponse,
} from '@/types/models';
import { normalizeUserTimeZone } from '@/lib/datetime';
import { useAuthStore } from '@/stores/authStore';
import { useHengChatStore } from '@/stores/hengChatStore';
import { useGuestAuthDialogStore } from '@/stores/guestAuthDialogStore';
import { HomeTopicLanding } from './components/HomeTopicLanding';
import {
  EMPTY_HOME_BRIEFING_CACHE,
  EMPTY_HOME_TAB_CACHE,
  readHomeFeedSession,
  writeHomeFeedSession,
  type HomeBriefingCache,
  type HomeTabCache,
} from './homeFeedSession';

const HOME_PAGE_LIMIT = 20;

function emptyStreamCache(): Record<HomeFeedStreamTab, HomeTabCache> {
  return {
    subscribed: { ...EMPTY_HOME_TAB_CACHE },
    recommended: { ...EMPTY_HOME_TAB_CACHE },
  };
}

function isStreamTab(tab: HomeFeedTab): tab is HomeFeedStreamTab {
  return tab === 'subscribed' || tab === 'recommended';
}

export function HomePage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const userTimeZone = normalizeUserTimeZone(useAuthStore((state) => state.user?.timeZone));
  const token = useAuthStore((state) => state.token);
  const requireGuestAuth = useGuestAuthDialogStore((state) => state.requireGuestAuth);
  const setHengDraft = useHengChatStore((state) => state.setDraft);
  const startNewChat = useHengChatStore((state) => state.startNewChat);
  const [searchParams, setSearchParams] = useSearchParams();
  const consumedIntent = useRef<string | null>(null);
  const skipNextLoad = useRef(false);
  const loadingMoreRef = useRef(false);
  const requestSeq = useRef(0);

  const boot = readHomeFeedSession();
  /** Signed-in: recompute default tab from today pulse each mount; guests skip. */
  const defaultTabResolved = useRef(!token);
  const userPickedTab = useRef(false);
  const tabRef = useRef<HomeFeedTab>(token ? (boot?.tab ?? 'briefing') : 'recommended');

  const openHeng = useCallback(
    (draft?: string) => {
      const text = typeof draft === 'string' && draft.trim() ? draft : '';
      const go = () => {
        startNewChat();
        if (text) setHengDraft(text);
        navigate('/app/chats');
      };
      if (!useAuthStore.getState().token) {
        requireGuestAuth({
          intent: { type: 'create', prompt: text, label: text },
          onSuccess: go,
        });
        return;
      }
      go();
    },
    [navigate, requireGuestAuth, setHengDraft, startNewChat],
  );

  const [tab, setTab] = useState<HomeFeedTab>(
    token ? (boot?.tab ?? 'briefing') : 'recommended',
  );
  tabRef.current = tab;
  const [cache, setCache] = useState<Record<HomeFeedStreamTab, HomeTabCache>>(
    () => boot?.cache ?? emptyStreamCache(),
  );
  const [briefing, setBriefing] = useState<HomeBriefingCache>(
    () => boot?.briefing ?? { ...EMPTY_HOME_BRIEFING_CACHE },
  );
  const cacheRef = useRef(cache);
  cacheRef.current = cache;
  const briefingRef = useRef(briefing);
  briefingRef.current = briefing;

  const [readableMonitorCount, setReadableMonitorCount] = useState(
    boot?.readableMonitorCount ?? 0,
  );
  const [dutyReport, setDutyReport] = useState<HomeFeedDutyReport | null>(
    boot?.dutyReport ?? null,
  );
  const initialLoaded =
    tab === 'briefing' ? Boolean(boot?.briefing?.loaded) : Boolean(boot?.cache?.[tab as HomeFeedStreamTab]?.loaded);
  const [loading, setLoading] = useState(!initialLoaded);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const current = isStreamTab(tab) ? cache[tab] : EMPTY_HOME_TAB_CACHE;

  useEffect(() => {
    writeHomeFeedSession({
      tab,
      cache,
      briefing,
      readableMonitorCount,
      dutyReport,
      defaultTabResolved: defaultTabResolved.current,
    });
  }, [tab, cache, briefing, readableMonitorCount, dutyReport]);

  const writeStreamTab = useCallback(
    (target: HomeFeedStreamTab, page: HomeFeedResponse, append: boolean) => {
      setReadableMonitorCount(page.readableMonitorCount);
      if (!append) setDutyReport(page.dutyReport ?? null);
      setCache((prev) => {
        const prevTab = prev[target];
        return {
          ...prev,
          [target]: {
            items: append ? [...prevTab.items, ...page.items] : page.items,
            nextCursor: page.nextCursor,
            hasMore: page.hasMore,
            loaded: true,
          },
        };
      });
    },
    [],
  );

  const writeBriefing = useCallback((page: MorningBriefingResponse) => {
    setReadableMonitorCount(page.readableMonitorCount);
    setBriefing({ data: page, loaded: true });
  }, []);

  const loadBriefing = useCallback(
    async (opts?: { soft?: boolean }) => {
      const seq = ++requestSeq.current;
      const soft = opts?.soft === true && briefingRef.current.loaded;
      setError(null);
      if (!soft) setLoading(!briefingRef.current.loaded);
      try {
        const page = await getMorningBriefing();
        if (seq !== requestSeq.current) return;
        const authed = Boolean(useAuthStore.getState().token);
        if (!defaultTabResolved.current && authed && !userPickedTab.current) {
          defaultTabResolved.current = true;
          writeBriefing(page);
          if (page.readableMonitorCount === 0) {
            const rec = await getHomeFeed({
              tab: 'recommended',
              limit: HOME_PAGE_LIMIT,
            });
            if (seq !== requestSeq.current) return;
            skipNextLoad.current = true;
            setTab('recommended');
            writeStreamTab('recommended', rec, false);
            return;
          }
          if ((page.stats?.pulseCount ?? 0) === 0) {
            const sub = await getHomeFeed({
              tab: 'subscribed',
              limit: HOME_PAGE_LIMIT,
            });
            if (seq !== requestSeq.current) return;
            skipNextLoad.current = true;
            setTab('subscribed');
            writeStreamTab('subscribed', sub, false);
            return;
          }
          if (tabRef.current !== 'briefing') {
            skipNextLoad.current = true;
            setTab('briefing');
          }
          return;
        }
        if (!defaultTabResolved.current) defaultTabResolved.current = true;
        writeBriefing(page);
      } catch (e) {
        if (seq !== requestSeq.current) return;
        setError(e instanceof Error ? e.message : t('common.loadFailed'));
        if (!soft) setBriefing({ data: null, loaded: true });
      } finally {
        if (seq === requestSeq.current) setLoading(false);
      }
    },
    [t, writeBriefing, writeStreamTab],
  );

  const loadFirstPage = useCallback(
    async (nextTab: HomeFeedStreamTab, opts?: { soft?: boolean }) => {
      const seq = ++requestSeq.current;
      const soft = opts?.soft === true && cacheRef.current[nextTab].loaded;
      setError(null);
      if (!soft) setLoading(!cacheRef.current[nextTab].loaded);
      try {
        const page = await getHomeFeed({
          tab: nextTab,
          limit: HOME_PAGE_LIMIT,
        });
        if (seq !== requestSeq.current) return;
        writeStreamTab(nextTab, page, false);
      } catch (e) {
        if (seq !== requestSeq.current) return;
        setError(e instanceof Error ? e.message : t('common.loadFailed'));
        if (!soft) {
          setCache((prev) => ({
            ...prev,
            [nextTab]: { ...EMPTY_HOME_TAB_CACHE, loaded: true },
          }));
        }
      } finally {
        if (seq === requestSeq.current) setLoading(false);
      }
    },
    [t, writeStreamTab],
  );

  const loadMore = useCallback(async () => {
    if (!isStreamTab(tab)) return;
    const snap = cacheRef.current[tab];
    if (!snap.hasMore || !snap.nextCursor || loadingMoreRef.current || loading) return;
    loadingMoreRef.current = true;
    setLoadingMore(true);
    setError(null);
    const targetTab = tab;
    const cursor = snap.nextCursor;
    try {
      const page = await getHomeFeed({
        tab: targetTab,
        limit: HOME_PAGE_LIMIT,
        cursor,
      });
      writeStreamTab(targetTab, page, true);
    } catch (e) {
      setError(e instanceof Error ? e.message : t('common.loadFailed'));
    } finally {
      loadingMoreRef.current = false;
      setLoadingMore(false);
    }
  }, [loading, t, tab, writeStreamTab]);

  useEffect(() => {
    if (skipNextLoad.current) {
      skipNextLoad.current = false;
      return;
    }
    // Signed-in: briefing picks default tab, then subscribed/recommended/today
    if (token && !defaultTabResolved.current && !userPickedTab.current) {
      const soft = briefingRef.current.loaded;
      void loadBriefing(soft ? { soft: true } : undefined);
      return;
    }
    if (tab === 'briefing') {
      const soft = briefingRef.current.loaded;
      void loadBriefing(soft ? { soft: true } : undefined);
      return;
    }
    const soft = cacheRef.current[tab].loaded;
    void loadFirstPage(tab, soft ? { soft: true } : undefined);
  }, [loadBriefing, loadFirstPage, tab, token]);

  useEffect(() => {
    const intent = searchParams.get('intent')?.trim() ?? '';
    if (!intent || consumedIntent.current === intent) return;
    consumedIntent.current = intent;
    openHeng(intent);
    const next = new URLSearchParams(searchParams);
    next.delete('intent');
    setSearchParams(next, { replace: true });
  }, [openHeng, searchParams, setSearchParams]);

  const handleTabChange = useCallback(
    (next: HomeFeedTab) => {
      if (next === tab) return;
      if ((next === 'subscribed' || next === 'briefing') && !useAuthStore.getState().token) {
        requireGuestAuth({
          onSuccess: () => {
            userPickedTab.current = true;
            defaultTabResolved.current = true;
            setError(null);
            setTab(next);
          },
        });
        return;
      }
      userPickedTab.current = true;
      defaultTabResolved.current = true;
      setError(null);
      setLoadingMore(false);
      loadingMoreRef.current = false;
      setTab(next);
    },
    [requireGuestAuth, tab],
  );

  const handleRetry = useCallback(() => {
    if (tab === 'briefing') void loadBriefing();
    else void loadFirstPage(tab);
  }, [loadBriefing, loadFirstPage, tab]);

  return (
    <div className="page-content-enter relative flex min-h-0 flex-1 flex-col overflow-hidden">
      <HomeTopicLanding
        tab={tab}
        items={current.items}
        briefing={briefing.data}
        briefingLoaded={briefing.loaded}
        loading={loading && (tab === 'briefing' ? !briefing.loaded : !current.loaded)}
        loadingMore={loadingMore}
        hasMore={current.hasMore}
        error={error}
        timeZone={userTimeZone}
        readableMonitorCount={readableMonitorCount}
        dutyReport={dutyReport}
        onTabChange={handleTabChange}
        onRetry={handleRetry}
        onLoadMore={() => void loadMore()}
        onOpenHeng={openHeng}
        showCreateHint={tab === 'subscribed'}
        isGuest={!token}
      />
    </div>
  );
}
