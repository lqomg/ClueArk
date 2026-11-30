import { create } from 'zustand';
import {
  createHengSession,
  getHengSession,
  streamHengMessage,
  type HengActivity,
  type HengMessage,
  type HengQuestion,
  type HengSession,
  type HengStreamEvent,
} from '@/api/heng';
import {
  withLocalMonitorPreview,
  type HengLinkedTopicContext,
} from '@/lib/hengLinkedTopic';
import { useMonitorWorkspaceStore } from '@/stores/monitorWorkspaceStore';

const TURN_POLL_MS = 2_000;
const TURN_POLL_MAX_MS = 12 * 60 * 1000;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Poll after SSE disconnect until server round completes */
async function waitForTurnSettle(sessionId: string): Promise<HengSession> {
  const deadline = Date.now() + TURN_POLL_MAX_MS;
  let last = await getHengSession(sessionId);
  while (last.turnRunning && Date.now() < deadline) {
    await sleep(TURN_POLL_MS);
    last = await getHengSession(sessionId);
  }
  if (last.turnRunning) {
    throw new Error('heng_turn_timeout');
  }
  return last;
}

type HengLiveTurn = {
  activities: HengActivity[];
  text: string;
  questions: HengQuestion[];
  /** Client send time for this round; progress bar elapsed seconds */
  startedAt: number;
};

type HengChatState = {
  session: HengSession | null;
  /** Local title fallback when opening Heng from topic detail; labels/examples without API preview */
  linkedTopic: HengLinkedTopicContext | null;
  live: HengLiveTurn | null;
  draft: string;
  busy: boolean;
  restoring: boolean;
  error: string | null;
  /** Increment after session add/remove to refresh sidebar lists */
  sessionListEpoch: number;

  setDraft: (draft: string) => void;
  /** Open session from topic: write local title, then hydrate server session */
  openLinkedSession: (opts: {
    session: HengSession;
    linked: HengLinkedTopicContext;
    draft?: string;
  }) => void;
  resetSession: () => void;
  startNewChat: () => void;
  /** After delete: clear local state if that session is open */
  afterSessionDeleted: (sessionId: string) => void;
  bumpSessionList: () => void;
  loadSession: (sessionId: string) => Promise<void>;
  /** While organizing baseline, refresh topic preview without rewriting chat messages */
  refreshOpenSession: () => Promise<void>;
  /** While organizing, write completed steps into current activity */
  pollBaselineProgress: () => Promise<void>;
  sendMessage: (fallbackError: string, textOverride?: string) => Promise<void>;
};

function hydrateSession(
  session: HengSession,
  linked: HengLinkedTopicContext | null | undefined,
): HengSession {
  return withLocalMonitorPreview(
    {
      ...session,
      monitorPreview: session.monitorPreview ?? null,
    },
    linked,
  );
}

function linkedMatchesSession(
  linked: HengLinkedTopicContext | null,
  session: HengSession,
): HengLinkedTopicContext | null {
  if (!linked?.id) return null;
  const mid = session.monitorId || session.monitorPreview?.id;
  if (mid && mid !== linked.id) return null;
  return linked;
}

export const useHengChatStore = create<HengChatState>((set, get) => ({
  session: null,
  linkedTopic: null,
  live: null,
  draft: '',
  busy: false,
  restoring: false,
  error: null,
  sessionListEpoch: 0,

  setDraft: (draft) => set({ draft: typeof draft === 'string' ? draft : '' }),

  openLinkedSession: ({ session, linked, draft }) => {
    set({
      session: hydrateSession(session, linked),
      linkedTopic: linked,
      draft: typeof draft === 'string' ? draft : '',
      live: null,
      error: null,
      restoring: false,
      busy: false,
    });
  },

  resetSession: () => {
    if (get().busy) return;
    set({ session: null, linkedTopic: null, live: null, draft: '', error: null });
  },

  startNewChat: () => {
    if (get().busy) return;
    set({
      session: null,
      linkedTopic: null,
      live: null,
      draft: '',
      error: null,
    });
  },

  afterSessionDeleted: (sessionId) => {
    const current = get().session;
    if (current?.id === sessionId) {
      set({
        session: null,
        linkedTopic: null,
        live: null,
        draft: '',
        error: null,
        busy: false,
      });
    }
    set((s) => ({ sessionListEpoch: s.sessionListEpoch + 1 }));
  },

  bumpSessionList: () => set((s) => ({ sessionListEpoch: s.sessionListEpoch + 1 })),

  loadSession: async (sessionId) => {
    if (get().busy) return;
    const current = get().session;
    // Topic page hydrated: keep local title, soft-refresh API preview in background
    if (current?.id === sessionId) {
      try {
        const next = await getHengSession(sessionId);
        if (get().busy || get().session?.id !== sessionId) return;
        const linked = linkedMatchesSession(get().linkedTopic, next);
        set({
          session: hydrateSession(next, linked),
          linkedTopic: linked,
        });
      } catch {
        /* keep local preview */
      }
      return;
    }
    set({ restoring: true, error: null, live: null, linkedTopic: null });
    try {
      let session = await getHengSession(sessionId);
      if (get().busy) {
        set({ restoring: false });
        return;
      }
      if (session.turnRunning) {
        set({
          session: hydrateSession(session, null),
          linkedTopic: null,
          restoring: false,
          draft: '',
          busy: true,
          error: null,
          live: {
            activities: [],
            text: '',
            questions: [],
            startedAt: Date.now(),
          },
        });
        try {
          session = await waitForTurnSettle(sessionId);
          if (get().session?.id !== sessionId) return;
          const hydrated = hydrateSession(session, null);
          set({
            session: hydrated,
            linkedTopic: null,
            live: null,
            busy: false,
            error: session.lastError
              ? displayHengError(session.lastError, 'heng_agent_failed')
              : null,
          });
          get().bumpSessionList();
          if (hydrated.monitorId || hydrated.monitorPreview?.id) {
            useMonitorWorkspaceStore.getState().bumpTopicList();
          }
        } catch (cause) {
          if (get().session?.id !== sessionId) return;
          set({
            busy: false,
            live: null,
            error: displayHengError(
              cause instanceof Error ? cause.message : 'heng_agent_failed',
              'heng_agent_failed',
            ),
          });
        }
        return;
      }
      set({
        session: hydrateSession(session, null),
        linkedTopic: null,
        restoring: false,
        draft: '',
        live: null,
      });
    } catch (cause) {
      set({
        restoring: false,
        error: cause instanceof Error ? cause.message : 'heng_session_not_found',
      });
    }
  },

  pollBaselineProgress: async () => {
    const current = get().session;
    const live = get().live;
    if (!current?.id || !live) return;
    const target = live.activities.find(
      (row) => row.tool === 'organize_baseline' && row.phase !== 'done',
    );
    if (!target) return;
    try {
      const next = await getHengSession(current.id);
      const lines = (next.baselineProgress ?? []).map((line) => line.trim()).filter(Boolean);
      if (!lines.length) return;
      const summary = lines.join('\n');
      const latest = get().live;
      if (!latest) return;
      const currentRow = latest.activities.find((row) => row.id === target.id);
      if (!currentRow || currentRow.phase === 'done' || currentRow.summary === summary) return;
      set({
        live: {
          ...latest,
          activities: latest.activities.map((row) =>
            row.id === target.id && row.phase !== 'done' ? { ...row, summary } : row,
          ),
        },
      });
    } catch {
      // Keep current step when progress poll fails
    }
  },

  refreshOpenSession: async () => {
    const current = get().session;
    if (!current?.id || get().busy) return;
    try {
      const next = await getHengSession(current.id);
      const latest = get().session;
      if (!latest || latest.id !== current.id || get().busy) return;
      const linked = linkedMatchesSession(get().linkedTopic, next);
      const hydrated = hydrateSession(
        { ...latest, monitorPreview: next.monitorPreview ?? null },
        linked,
      );
      const prev = latest.monitorPreview;
      const merged = hydrated.monitorPreview;
      if (
        prev?.baselineStatus === merged?.baselineStatus &&
        prev?.productStatus === merged?.productStatus &&
        prev?.coverImageUrl === merged?.coverImageUrl &&
        prev?.title === merged?.title &&
        Boolean(prev?.deleted) === Boolean(merged?.deleted)
      ) {
        return;
      }
      set({
        session: hydrated,
        linkedTopic: linked,
      });
      // Refresh sidebar when topic first appears in session (e.g. after reload to fill preview)
      if (!prev?.id && merged?.id && !merged.deleted) {
        useMonitorWorkspaceStore.getState().bumpTopicList();
      }
    } catch {
      // Keep current organizing state when poll fails
    }
  },

  sendMessage: async (fallbackError, textOverride) => {
    const { draft, busy, session } = get();
    const text = (textOverride ?? draft).trim();
    const keepDraft = textOverride != null;
    if (!text || busy) return;

    set({ busy: true, error: null });
    let current = session;
    let created = false;
    try {
      if (!current) {
        current = await createHengSession();
        created = true;
      }
    } catch (cause) {
      set({
        busy: false,
        error: cause instanceof Error ? cause.message : fallbackError,
      });
      return;
    }
    if (created) get().bumpSessionList();

    const messageCountBefore = current.messages.length;
    const optimistic: HengMessage = {
      role: 'user',
      text,
      activities: [],
      questions: [],
      createdAt: new Date().toISOString(),
    };
    set({
      session: hydrateSession(
        {
          ...current,
          messages: [...current.messages, optimistic],
        },
        get().linkedTopic,
      ),
      draft: keepDraft ? draft : '',
      live: { activities: [], text: '', questions: [], startedAt: Date.now() },
    });

    let textBuf = '';
    let activities: HengActivity[] = [];
    let questions: HengQuestion[] = [];
    const turnStartedAt = Date.now();
    const outcome: { session: HengSession | null } = { session: null };
    let streamError = '';
    let sawEvent = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const publish = () => {
      const prevStarted = get().live?.startedAt ?? turnStartedAt;
      set({
        live: {
          text: textBuf,
          activities,
          questions,
          startedAt: prevStarted,
        },
      });
    };
    const schedule = () => {
      if (timer != null) return;
      timer = setTimeout(() => {
        timer = null;
        publish();
      }, 40);
    };

    const finishWithSession = (nextRaw: HengSession, errHint?: string) => {
      const linked = linkedMatchesSession(get().linkedTopic, nextRaw);
      const next = hydrateSession(nextRaw, linked);
      set({
        session: next,
        linkedTopic: linked,
        live: null,
        busy: false,
        error: errHint
          ? displayHengError(errHint, fallbackError)
          : next.lastError
            ? displayHengError(next.lastError, fallbackError)
            : null,
      });
      get().bumpSessionList();
      if (next.monitorId || next.monitorPreview?.id) {
        useMonitorWorkspaceStore.getState().bumpTopicList();
      }
    };

    try {
      await streamHengMessage(current.id, text, (event: HengStreamEvent) => {
        sawEvent = true;
        if (event.type === 'delta') {
          textBuf += event.text;
          schedule();
          return;
        }
        if (event.type === 'activity') {
          activities = upsertActivity(activities, event.activity);
          publish();
          // Refresh topic sidebar on upsert_monitor success; do not wait for full round
          if (
            event.activity.tool === 'upsert_monitor' &&
            event.activity.phase === 'done' &&
            event.activity.ok
          ) {
            useMonitorWorkspaceStore.getState().bumpTopicList();
          }
          return;
        }
        if (event.type === 'questions') {
          questions = event.questions;
          publish();
          return;
        }
        if (event.type === 'done') {
          outcome.session = event.session;
          return;
        }
        if (event.type === 'error') {
          streamError = event.message;
        }
      });
    } catch (cause) {
      if (timer != null) clearTimeout(timer);
      // SSE cut off: server likely still running; poll for result, do not surface network error yet
      try {
        publish();
        const settled = await waitForTurnSettle(current.id);
        if (get().session?.id !== current.id) return;
        // Request never landed: session message count unchanged
        if (settled.messages.length <= messageCountBefore) {
          set({
            session: hydrateSession(current, get().linkedTopic),
            draft: keepDraft ? get().draft : text,
            live: null,
            busy: false,
            error: displayHengError(
              cause instanceof Error ? cause.message : fallbackError,
              fallbackError,
            ),
          });
          return;
        }
        finishWithSession(
          settled,
          settled.lastError
            ? settled.lastError
            : settled.messages.length > messageCountBefore + 1
              ? undefined
              : cause instanceof Error
                ? cause.message
                : fallbackError,
        );
        return;
      } catch (recoverCause) {
        if (get().session?.id !== current.id) return;
        set({
          draft: keepDraft ? get().draft : !sawEvent ? text : get().draft,
          live: null,
          busy: false,
          error: displayHengError(
            recoverCause instanceof Error ? recoverCause.message : fallbackError,
            fallbackError,
          ),
        });
        return;
      }
    }

    if (timer != null) clearTimeout(timer);

    if (outcome.session) {
      finishWithSession(outcome.session);
      return;
    }

    // Stream ended without done: fetch session once as fallback
    try {
      const settled = await waitForTurnSettle(current.id);
      if (get().session?.id !== current.id) return;
      finishWithSession(settled, streamError || undefined);
      return;
    } catch {
      /* fall through to partial */
    }

    const base = get().session ?? current;
    const partial: HengMessage[] =
      textBuf.trim() || activities.length || questions.length
        ? [
            {
              role: 'assistant',
              text: textBuf,
              activities: activities.filter((row) => row.phase === 'done'),
              questions,
              createdAt: new Date().toISOString(),
            },
          ]
        : [];
    set({
      session: hydrateSession(
        {
          ...base,
          messages: [...base.messages, ...partial],
        },
        get().linkedTopic,
      ),
      live: null,
      busy: false,
      error: displayHengError(streamError, fallbackError),
    });
    get().bumpSessionList();
  },
}));

function upsertActivity(list: HengActivity[], activity: HengActivity): HengActivity[] {
  const normalized: HengActivity = {
    ...activity,
    links: activity.links ?? [],
    entities: activity.entities ?? [],
  };
  const index = list.findIndex((row) => row.id === normalized.id);
  if (index < 0) return [...list, normalized];
  const next = list.slice();
  next[index] = normalized;
  return next;
}

const HENG_ERROR_CODES = new Set([
  'heng_rate_limited',
  'heng_agent_failed',
  'heng_llm_not_configured',
  'heng_turn_in_progress',
  'heng_turn_timeout',
]);

function displayHengError(message: string, fallback: string): string {
  const text = message.trim();
  if (!text) return fallback;
  if (HENG_ERROR_CODES.has(text)) return text;
  if (/^[a-z0-9_]+$/i.test(text)) return fallback;
  return text;
}
