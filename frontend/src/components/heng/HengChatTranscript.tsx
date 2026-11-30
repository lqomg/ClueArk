import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowUpRight, Check, Loader2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import type {
  HengActivity,
  HengActivityEntity,
  HengMessage,
  HengMonitorPreview,
  HengQuestion,
} from '@/api/heng';
import type { WebTranslationKey } from '@/i18n/locales/en';
import { cn } from '@/lib/cn';
import { formatChatMessageTime, normalizeUserTimeZone } from '@/lib/datetime';
import { useAuthStore } from '@/stores/authStore';
import { HengChoiceForm } from './HengChoiceForm';

type StepTiming = { startedAt: number; endedAt?: number };

function useElapsedClock(active: boolean): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    setNow(Date.now());
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [active]);
  return now;
}

function formatElapsed(
  ms: number,
  t: (key: WebTranslationKey, options?: Record<string, unknown>) => string,
): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  if (totalSec < 60) return t('home.hengProcessElapsedSec', { count: totalSec });
  const minutes = Math.floor(totalSec / 60);
  const seconds = totalSec % 60;
  return t('home.hengProcessElapsedMin', { minutes, seconds });
}

function activityTimingKey(activity: HengActivity, index: number): string {
  return activity.id || `idx-${index}-${activity.tool}`;
}

const TOOL_KEYS: Record<string, WebTranslationKey> = {
  web_search: 'home.hengToolSearch',
  web_fetch: 'home.hengToolFetch',
  search_corpus: 'home.hengToolCorpus',
  recommend_sources: 'home.hengToolRecommend',
  bind_sources: 'home.hengToolBind',
  organize_baseline: 'home.hengToolBaseline',
  upsert_monitor: 'home.hengToolMonitor',
  suggest_source: 'home.hengToolSuggestSource',
  ask_user: 'home.hengToolAsk',
  list_my_monitors: 'home.hengToolListMonitors',
  get_monitor_detail: 'home.hengToolGetMonitor',
  get_monitor_recent_developments: 'home.hengToolDevelopments',
};

/** Truncate extreme long links while streaming; expand to full after */
const PULSE_STREAM_MAX = 12;

function isAlarmingFailure(activity: HengActivity): boolean {
  if (activity.phase !== 'done' || activity.ok) return false;
  if (activity.tool === 'suggest_source') return false;
  return true;
}

type HengChatTranscriptProps = {
  messages: HengMessage[];
  live: {
    activities: HengActivity[];
    text: string;
    questions: HengQuestion[];
    startedAt?: number;
  } | null;
  busy: boolean;
  wide: boolean;
  canAnswer: boolean;
  topicPreview?: HengMonitorPreview | null;
  onChoose: (answer: string) => void;
};

export function HengChatTranscript({
  messages,
  live,
  busy,
  wide,
  canAnswer,
  topicPreview,
  onChoose,
}: HengChatTranscriptProps) {
  const { t } = useTranslation();
  const timeZone = normalizeUserTimeZone(useAuthStore((s) => s.user?.timeZone));
  const last = messages.length - 1;
  const boundEntities = useMemo(() => collectBoundEntities(messages, live), [messages, live]);
  /** Attach to the "create topic" turn; do not sink with later follow-ups */
  const topicTurnIndex = useMemo(() => findTopicCreatedTurnIndex(messages), [messages]);
  const showTopicOnLive = Boolean(
    topicPreview && live && topicTurnIndex == null && turnCreatesTopic(live.activities),
  );

  return (
    <div className={cn('space-y-5', wide ? 'mx-auto max-w-2xl' : '')}>
      {messages.map((message, index) => {
        if (message.role === 'user') {
          const prevQuestions =
            index > 0 && messages[index - 1]?.role === 'assistant'
              ? (messages[index - 1]?.questions ?? [])
              : [];
          return (
            <UserBubble
              key={messageKey(message, index)}
              text={message.text}
              prevQuestions={prevQuestions}
              createdAt={message.createdAt}
              timeZone={timeZone}
            />
          );
        }
        const showTopicCard = Boolean(topicPreview && index === topicTurnIndex);
        return (
          <div key={messageKey(message, index)} className="space-y-2">
            <AssistantTurn
              label={t('home.hengAssistant')}
              activities={message.activities ?? []}
              questions={message.questions ?? []}
              text={message.text}
              streaming={false}
              createdAt={message.createdAt}
              timeZone={timeZone}
              hasTopicCard={showTopicCard}
              canAnswer={canAnswer && index === last}
              onChoose={onChoose}
            />
            {showTopicCard && topicPreview ? (
              <TopicPreviewBlock preview={topicPreview} boundEntities={boundEntities} />
            ) : null}
          </div>
        );
      })}
      {live ? (
        <div className="space-y-2">
          <AssistantTurn
            label={t('home.hengAssistant')}
            activities={live.activities}
            questions={live.questions}
            text={live.text}
            streaming={busy}
            thinkingLabel={t('home.hengThinking')}
            turnStartedAt={live.startedAt ?? null}
            createdAt={
              live.startedAt != null ? new Date(live.startedAt).toISOString() : null
            }
            timeZone={timeZone}
            hasTopicCard={showTopicOnLive}
            canAnswer={false}
            onChoose={onChoose}
          />
          {showTopicOnLive && topicPreview ? (
            <TopicPreviewBlock preview={topicPreview} boundEntities={boundEntities} />
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

/** Create-topic tool turn: first successful upsert_monitor, else bind/baseline; else first assistant turn with activity */
export function findTopicCreatedTurnIndex(messages: HengMessage[]): number | null {
  let toolFallback: number | null = null;
  let anyActivityFallback: number | null = null;
  for (let i = 0; i < messages.length; i++) {
    const message = messages[i];
    if (message?.role !== 'assistant') continue;
    const activities = message.activities ?? [];
    if (activities.some((row) => row.tool === 'upsert_monitor' && row.phase === 'done' && row.ok)) {
      return i;
    }
    if (
      toolFallback == null &&
      activities.some(
        (row) =>
          (row.tool === 'bind_sources' || row.tool === 'organize_baseline') &&
          row.phase === 'done' &&
          row.ok,
      )
    ) {
      toolFallback = i;
    }
    if (anyActivityFallback == null && activities.some((row) => row.phase === 'done')) {
      anyActivityFallback = i;
    }
  }
  return toolFallback ?? anyActivityFallback;
}

function turnCreatesTopic(activities: HengActivity[]): boolean {
  return activities.some(
    (row) =>
      (row.tool === 'upsert_monitor' ||
        row.tool === 'bind_sources' ||
        row.tool === 'organize_baseline') &&
      row.phase === 'done' &&
      row.ok,
  );
}

function TopicPreviewBlock({
  preview,
  boundEntities,
}: {
  preview: HengMonitorPreview;
  boundEntities: HengActivityEntity[];
}) {
  if (isBaselineOrganizing(preview)) return <BaselineOrganizing />;
  return <TopicCreatedCard preview={preview} boundEntities={boundEntities} />;
}

function messageKey(message: HengMessage, index: number): string {
  return `${message.role}-${message.createdAt ?? 'local'}-${index}`;
}

/**
 * Parse mechanical choice-form text (e.g. `main:…?: optionA\nalso…: B, C`),
 * Restore clean selected chips; show free-form input as-is.
 */
export function extractStructuredChoicePills(
  text: string,
  prevQuestions: HengQuestion[],
): string[] | null {
  const lines = text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
  if (!lines.length) return null;

  const prompts = new Set(prevQuestions.map((q) => q.prompt.trim()).filter(Boolean));
  const pills: string[] = [];
  for (const line of lines) {
    let matchedValue = '';
    for (const prompt of prompts) {
      const prefix = `${prompt}：`;
      if (line.startsWith(prefix)) {
        matchedValue = line.slice(prefix.length).trim();
        break;
      }
    }
    if (!matchedValue) {
      // Fallback match: `…?: value` or `…): value`
      const m = line.match(/^.{2,60}[？?）)]\s*[：:]\s*(.+)$/);
      if (m?.[1]) matchedValue = m[1].trim();
    }
    if (!matchedValue) return null;
    for (const item of matchedValue.split('、')) {
      const clean = item.trim();
      if (clean) pills.push(clean);
    }
  }
  return pills.length ? pills : null;
}

function MessageTime({
  createdAt,
  timeZone,
  className,
}: {
  createdAt?: string | null;
  timeZone: string;
  className?: string;
}) {
  const label = formatChatMessageTime(createdAt, timeZone);
  if (!label) return null;
  return (
    <time
      dateTime={createdAt ?? undefined}
      className={cn(
        'shrink-0 tabular-nums text-[11px] leading-4 tracking-tight text-[#B0B5AE]',
        className,
      )}
    >
      {label}
    </time>
  );
}

function UserBubble({
  text,
  prevQuestions,
  createdAt,
  timeZone,
}: {
  text: string;
  prevQuestions: HengQuestion[];
  createdAt?: string | null;
  timeZone: string;
}) {
  const pills = useMemo(
    () => extractStructuredChoicePills(text, prevQuestions),
    [text, prevQuestions],
  );

  if (pills) {
    return <ChoiceConfirmRow pills={pills} createdAt={createdAt} timeZone={timeZone} />;
  }

  return (
    <div className="flex items-end justify-end gap-2">
      <div className="max-w-[80%] rounded-[20px] bg-[#F3F3F0] px-4 py-2.5 text-[15px] leading-7 text-[#1F2320] whitespace-pre-wrap">
        {text}
      </div>
      <MessageTime createdAt={createdAt} timeZone={timeZone} className="mb-1.5" />
    </div>
  );
}

/** Choice submit echo: centered confirmed + chips, not fake user bubble */
function ChoiceConfirmRow({
  pills,
  createdAt,
  timeZone,
}: {
  pills: string[];
  createdAt?: string | null;
  timeZone: string;
}) {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col items-center gap-2 px-2">
      <div className="flex items-center gap-2">
        <span className="text-[11px] font-medium tracking-tight text-[#8A918B]">
          {t('home.hengChoiceConfirmed')}
        </span>
        <MessageTime createdAt={createdAt} timeZone={timeZone} />
      </div>
      <div className="flex max-w-[92%] flex-wrap justify-center gap-1.5">
        {pills.map((pill, idx) => (
          <span
            key={`${pill}-${idx}`}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#E5E7E1] bg-white px-2.5 py-1 text-[12.5px] font-medium text-[#2A302B]"
          >
            <Check className="size-3 text-[#5C6B5A]" strokeWidth={2.5} aria-hidden />
            <span>{pill}</span>
          </span>
        ))}
      </div>
    </div>
  );
}

function AssistantTurn({
  label,
  activities,
  questions,
  text,
  streaming,
  thinkingLabel,
  turnStartedAt,
  createdAt,
  timeZone,
  hasTopicCard,
  canAnswer,
  onChoose,
}: {
  label: string;
  activities: HengActivity[];
  questions: HengQuestion[];
  text: string;
  streaming: boolean;
  thinkingLabel?: string;
  turnStartedAt?: number | null;
  createdAt?: string | null;
  timeZone?: string;
  hasTopicCard: boolean;
  canAnswer: boolean;
  onChoose: (answer: string) => void;
}) {
  // Drop ask_user tool activity to avoid filler headers like "Done: please choose"
  const visibleActivities = useMemo(
    () => activities.filter((row) => row.tool !== 'ask_user'),
    [activities],
  );
  const showWaiting = streaming && !text;

  return (
    <div className="mr-6">
      <div className="mb-1.5 flex items-center gap-2">
        <img
          src="/clueark-icon.svg"
          alt=""
          width={20}
          height={20}
          className="size-5 shrink-0 rounded-[5px]"
          decoding="async"
        />
        <span className="text-[12px] font-medium tracking-tight text-[#6B716A]">
          {label}
        </span>
        <MessageTime
          createdAt={createdAt}
          timeZone={timeZone ?? 'Asia/Shanghai'}
          className="ml-auto"
        />
      </div>
      {streaming && visibleActivities.length ? (
        <ActivityPulse
          activities={visibleActivities}
          streaming
          hasTopicCard={hasTopicCard}
          turnStartedAt={turnStartedAt}
        />
      ) : null}
      {showWaiting ? (
        <WaitingStatusLine
          activities={visibleActivities}
          turnStartedAt={turnStartedAt ?? null}
          thinkingLabel={thinkingLabel ?? ''}
        />
      ) : null}
      {text ? (
        <div
          className={cn(
            'text-[15px] leading-7 text-[#1F2320] whitespace-pre-wrap',
            visibleActivities.length && streaming ? 'mt-2.5' : '',
          )}
        >
          {text.replace(/\*\*/g, '')}
          {streaming ? (
            <span className="ml-0.5 inline-block h-3.5 w-1.5 translate-y-0.5 animate-pulse bg-[#1F2320]/70" />
          ) : null}
        </div>
      ) : null}
      {questions.length ? (
        <HengChoiceForm
          questions={questions}
          disabled={!canAnswer}
          onChoose={onChoose}
        />
      ) : null}
    </div>
  );
}

/** No body yet: thinking only, or post-tool thinking elapsed */
function WaitingStatusLine({
  activities,
  turnStartedAt,
  thinkingLabel,
}: {
  activities: HengActivity[];
  turnStartedAt: number | null;
  thinkingLabel: string;
}) {
  const { t } = useTranslation();
  const hasWorking = activities.some((row) => row.phase !== 'done');
  const writingStartRef = useRef<number | null>(null);
  const ticking = Boolean(turnStartedAt) && !hasWorking;
  const now = useElapsedClock(ticking);

  useEffect(() => {
    if (activities.length > 0 && !hasWorking) {
      if (writingStartRef.current == null) writingStartRef.current = Date.now();
    } else {
      writingStartRef.current = null;
    }
  }, [activities.length, hasWorking]);

  if (hasWorking) return null;

  const isAfterTools = activities.length > 0;
  const startedAt = isAfterTools
    ? (writingStartRef.current ?? now)
    : (turnStartedAt ?? now);
  const elapsed = formatElapsed(now - startedAt, t);

  return (
    <div
      className={cn(
        'flex items-center justify-between gap-3',
        isAfterTools ? 'mt-1' : '',
      )}
      role="status"
    >
      <div className="flex min-w-0 items-center gap-2">
        <Loader2 className="size-3 shrink-0 animate-spin text-[#5C6B5A]" aria-hidden />
        <p className="truncate text-[13px] leading-6 text-[#8A918B]">{thinkingLabel}</p>
      </div>
      <span className="shrink-0 tabular-nums text-[12px] font-semibold leading-6 text-[#6B716A]">
        {elapsed}
      </span>
    </div>
  );
}

/** Show real tool steps only while streaming; no process block after */
function ActivityPulse({
  activities,
  streaming,
  turnStartedAt,
}: {
  activities: HengActivity[];
  streaming: boolean;
  hasTopicCard?: boolean;
  turnStartedAt?: number | null;
}) {
  const { t } = useTranslation();
  const displayActivities = useMemo(
    () => activities.filter((row) => row.tool !== 'ask_user'),
    [activities],
  );
  const lines = useMemo(() => buildPulseLines(displayActivities, t), [displayActivities, t]);
  const timingRef = useRef(new Map<string, StepTiming>());
  const hasWorking = displayActivities.some((row) => row.phase !== 'done');
  const now = useElapsedClock(streaming && hasWorking);
  const activitySig = displayActivities
    .map((row, i) => `${activityTimingKey(row, i)}:${row.phase}`)
    .join('|');

  useEffect(() => {
    if (!streaming) return;
    const stamp = Date.now();
    displayActivities.forEach((activity, index) => {
      const key = activityTimingKey(activity, index);
      let row = timingRef.current.get(key);
      if (!row) {
        const seed =
          timingRef.current.size === 0 && turnStartedAt != null ? turnStartedAt : stamp;
        row = { startedAt: seed };
        timingRef.current.set(key, row);
      }
      if (activity.phase === 'done' && row.endedAt == null) {
        row.endedAt = stamp;
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activitySig, streaming, turnStartedAt]);

  if (!streaming || !lines.length) return null;

  const visible =
    lines.length > PULSE_STREAM_MAX ? lines.slice(-PULSE_STREAM_MAX) : lines;
  const offset = Math.max(0, lines.length - visible.length);

  return (
    <div
      className="my-1.5 rounded-xl border border-[#EAEBE6] bg-white px-3 py-2.5"
      aria-live="polite"
    >
      {lines.length > PULSE_STREAM_MAX ? (
        <p className="mb-2 text-[11px] leading-4 text-[#8A918B]">
          {t('home.hengProcessSteps', { count: lines.length })}
        </p>
      ) : null}
      <ul className="space-y-2">
        {visible.map((line, index) => {
          const isLatest = index === visible.length - 1;
          const absoluteIndex = offset + index;
          const source = displayActivities[absoluteIndex];
          const stableKey = source
            ? activityTimingKey(source, absoluteIndex)
            : line.key;
          const timing = timingRef.current.get(stableKey);
          const elapsedMs = timing != null ? (timing.endedAt ?? now) - timing.startedAt : 0;
          const showElapsed = elapsedMs >= 1000;
          return (
            <li
              key={stableKey}
              className={cn(
                'flex items-start gap-2 transition-opacity duration-300',
                isLatest ? 'opacity-100' : 'opacity-50',
              )}
            >
              {line.working ? (
                <Loader2 className="mt-1 size-3 shrink-0 animate-spin text-[#5C6B5A]" aria-hidden />
              ) : (
                <span
                  className={cn(
                    'mt-1.5 size-1.5 shrink-0 rounded-full',
                    line.failed ? 'bg-[#B85C4B]' : 'bg-[#8FA08F]',
                  )}
                />
              )}
              <div className="min-w-0 flex-1">
                <div className="flex items-start gap-2">
                  <p
                    className={cn(
                      'min-w-0 flex-1 text-[12.5px] leading-5',
                      line.failed
                        ? 'text-[#B85C4B]'
                        : isLatest
                          ? 'font-medium text-[#2A302B]'
                          : 'text-[#6B716A]',
                    )}
                  >
                    {line.label}
                    {line.detail ? (
                      <span className="font-normal text-[#8A918B]"> · {line.detail}</span>
                    ) : null}
                  </p>
                  {showElapsed ? (
                    <span
                      className={cn(
                        'shrink-0 tabular-nums text-[11.5px] leading-5',
                        line.working ? 'font-semibold text-[#5C6B5A]' : 'text-[#8A918B]',
                      )}
                    >
                      {formatElapsed(elapsedMs, t)}
                    </span>
                  ) : null}
                </div>
                {line.entities.length ? (
                  <div className="mt-1 flex flex-wrap items-center gap-1.5">
                    {line.entities.slice(0, 6).map((entity) => (
                      <span
                        key={entity.id || entity.label}
                        className="inline-flex max-w-[11rem] items-center gap-1 rounded-full border border-[#E6E8E2] bg-white py-0.5 pr-2 pl-0.5"
                        title={entity.label}
                      >
                        <EntityAvatar entity={entity} size={15} />
                        <span className="truncate text-[11px] leading-4 text-[#4A504B]">
                          {entity.label}
                        </span>
                      </span>
                    ))}
                  </div>
                ) : null}
                {line.links.length ? (
                  <ul className="mt-1 space-y-0.5">
                    {line.links.slice(0, 2).map((link) => {
                      const href = safeHttpUrl(link.url);
                      const host = hostname(link.url);
                      const title = link.title || host || link.url;
                      return (
                        <li key={link.url || title} className="flex min-w-0 items-center gap-1.5">
                          {host ? (
                            <img
                              src={faviconForUrl(link.url)}
                              alt=""
                              className="size-3.5 shrink-0 rounded-sm"
                            />
                          ) : null}
                          {href ? (
                            <a
                              href={href}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="truncate text-[11px] leading-4 text-[#6B716A] hover:text-[#1F2320]"
                            >
                              {host ? `${host} · ${title}` : title}
                            </a>
                          ) : (
                            <span className="truncate text-[11px] leading-4 text-[#6B716A]">
                              {title}
                            </span>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                ) : null}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

type PulseLine = {
  key: string;
  label: string;
  detail: string;
  working: boolean;
  failed: boolean;
  entities: HengActivityEntity[];
  links: { title: string; url: string }[];
};

function buildPulseLines(
  activities: HengActivity[],
  t: (key: WebTranslationKey, options?: Record<string, unknown>) => string,
): PulseLine[] {
  return activities.map((activity, index) => {
    const toolKey = TOOL_KEYS[activity.tool] ?? 'home.hengToolGeneric';
    const entities = dedupeEntities(activity.entities ?? []);
    const links = dedupeLinks(activity.links ?? []);
    const summary =
      activity.summary && !/^\d+$/.test(activity.summary) ? activity.summary.trim() : '';
    const detail =
      summary ||
      (activity.query && activity.query.trim()) ||
      (links[0] ? hostname(links[0].url) || links[0].title : '') ||
      (entities[0]?.label ?? '');
    return {
      key: activityTimingKey(activity, index),
      label: t(toolKey),
      detail,
      working: activity.phase !== 'done',
      failed: isAlarmingFailure(activity),
      entities,
      links,
    };
  });
}

function collectBoundEntities(
  messages: HengMessage[],
  live: { activities: HengActivity[] } | null,
): HengActivityEntity[] {
  const allActs: HengActivity[] = [];
  for (const m of messages) {
    for (const a of m.activities ?? []) allActs.push(a);
  }
  for (const a of live?.activities ?? []) allActs.push(a);

  const bound = [...allActs]
    .reverse()
    .find((a) => a.tool === 'bind_sources' && (a.entities?.length ?? 0) > 0);
  if (bound) return dedupeEntities(bound.entities);

  const out: HengActivityEntity[] = [];
  for (const a of allActs) {
    if (a.tool === 'bind_sources' || a.tool === 'recommend_sources' || a.tool === 'suggest_source') {
      out.push(...(a.entities ?? []));
    }
  }
  return dedupeEntities(out);
}

function EntityAvatar({ entity, size }: { entity: HengActivityEntity; size: number }) {
  return (
    <span
      className="inline-flex shrink-0 overflow-hidden rounded-full bg-[#EFEDE7]"
      style={{ width: size, height: size }}
    >
      {entity.avatarUrl ? (
        <img src={entity.avatarUrl} alt="" className="size-full object-cover" />
      ) : (
        <span className="grid size-full place-items-center text-[9px] font-bold text-[#5C5952]">
          {entity.label.slice(0, 1).toUpperCase()}
        </span>
      )}
    </span>
  );
}

function dedupeEntities(entities: HengActivityEntity[]): HengActivityEntity[] {
  const seen = new Set<string>();
  const out: HengActivityEntity[] = [];
  for (const entity of entities) {
    const key = entity.id || entity.label;
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(entity);
  }
  return out;
}

function dedupeLinks(links: { title: string; url: string }[]): { title: string; url: string }[] {
  const seen = new Set<string>();
  const out: { title: string; url: string }[] = [];
  for (const link of links) {
    const key = link.url || link.title;
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(link);
  }
  return out;
}

function hostname(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
}

function faviconForUrl(url: string): string {
  const host = hostname(url);
  if (!host) return '';
  return `https://www.google.com/s2/favicons?domain=${encodeURIComponent(host)}&sz=64`;
}

function safeHttpUrl(value: string): string | null {
  try {
    const url = new URL(value);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    return url.toString();
  } catch {
    return null;
  }
}

export function isBaselineOrganizing(preview: HengMonitorPreview): boolean {
  if (preview.deleted) return false;
  return preview.baselineStatus === 'pending' && preview.productStatus === 'watch_pending';
}

function BaselineOrganizing() {
  const { t } = useTranslation();
  return (
    <div
      className="mr-6 flex items-center gap-2.5 rounded-2xl border border-[#EAEBE6] bg-[#FAFAF7] px-3.5 py-2.5"
      role="status"
    >
      <Loader2 className="size-3.5 shrink-0 animate-spin text-[#5C6B5A]" aria-hidden />
      <div className="min-w-0">
        <p className="text-[13px] font-medium leading-5 text-[#2A302B]">
          {t('home.topicPreparing')}
        </p>
        <p className="text-[11.5px] leading-4 text-[#8A918B]">
          {t('home.hengTopicHintPending')}
        </p>
      </div>
    </div>
  );
}

function TopicCreatedCard({
  preview,
  boundEntities,
}: {
  preview: HengMonitorPreview;
  boundEntities: HengActivityEntity[];
}) {
  const { t } = useTranslation();
  const deleted = Boolean(preview.deleted);
  const failed = !deleted && preview.baselineStatus === 'failed';
  const catchingUp = !deleted && !failed && preview.baselineStatus === 'catching_up';
  const empty =
    !deleted &&
    !failed &&
    !catchingUp &&
    (preview.baselineStatus === 'empty' ||
      preview.productStatus === 'insufficient' ||
      preview.productStatus === 'insufficient_evidence');
  const statusLabel = deleted
    ? t('home.hengTopicDeleted')
    : failed
      ? t('home.hengTopicBaselineFailedHint')
      : catchingUp
        ? t('topic.stateCatchingUp')
        : empty
          ? t('home.topicInsufficient')
          : t('home.topicWatching');
  const hint = deleted
    ? t('home.hengTopicDeletedHint')
    : failed
      ? ''
      : catchingUp
        ? t('home.hengTopicHintCatchingUp')
        : empty
          ? t('home.hengTopicHintEmpty')
          : t('home.hengTopicHint');

  const coverUrl = preview.coverImageUrl?.trim() ?? '';

  return (
    <div className="mr-6 mt-2 overflow-hidden rounded-2xl border border-[#DFE3DC] bg-gradient-to-b from-[#FAFAF7] to-white shadow-[0_2px_10px_rgba(31,35,32,0.04)]">
      {coverUrl ? (
        <img
          src={coverUrl}
          alt=""
          className="h-[7.5rem] w-full bg-[#fcfcfb] object-cover"
          loading="lazy"
          decoding="async"
        />
      ) : null}
      <div className="p-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="inline-flex items-center gap-1.5">
              <span
                className={cn(
                  'size-1.5 rounded-full',
                  deleted
                    ? 'bg-[#B85C4B]'
                    : failed
                      ? 'bg-[#C47A12]'
                      : 'bg-[#4E7A52]',
                )}
              />
              <span className="text-[11px] font-medium text-[#7A817B]">
                {deleted
                  ? t('home.hengTopicDeletedLabel')
                  : failed
                    ? t('home.hengTopicBaselineFailed')
                    : t('home.hengTopicCreated')}
              </span>
            </div>
            <p
              className={cn(
                'mt-1 line-clamp-2 text-[15px] font-semibold tracking-tight',
                deleted ? 'text-[#8A918B] line-through' : 'text-[#1F2320]',
              )}
            >
              {preview.title || t('home.hengToolMonitor')}
            </p>
            <p
              className={cn(
                'mt-0.5 text-[12px] leading-5',
                deleted ? 'text-ark-danger' : 'text-[#6B716A]',
              )}
            >
              {statusLabel}
              {hint ? <span className="text-[#8A918B]"> · {hint}</span> : null}
            </p>
          </div>
          {deleted ? null : (
            <Link
              to={`/app/topics/${encodeURIComponent(preview.id)}`}
              className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#1F2320] px-3.5 py-1.5 text-[12px] font-medium text-white transition-colors hover:bg-[#333934]"
            >
              <span>{t('home.hengTopicOpen')}</span>
              <ArrowUpRight className="size-3.5" aria-hidden />
            </Link>
          )}
        </div>

        {!deleted && boundEntities.length > 0 ? (
          <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-[#ECEEE9] pt-2.5">
            {boundEntities.slice(0, 7).map((entity) => (
              <span
                key={entity.id || entity.label}
                className="inline-flex max-w-[10.5rem] items-center gap-1 rounded-full border border-[#E5E8E1] bg-white py-0.5 pr-2 pl-0.5"
                title={entity.label}
              >
                <EntityAvatar entity={entity} size={15} />
                <span className="truncate text-[11px] leading-4 text-[#4A504B]">
                  {entity.label}
                </span>
              </span>
            ))}
          </div>
        ) : null}
      </div>
    </div>
  );
}
