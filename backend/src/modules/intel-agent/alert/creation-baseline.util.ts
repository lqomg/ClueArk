import {
  FALLBACK_APP_LOCALE,
  LOCALE_OUTPUT_LABEL,
  normalizeLocale,
  type SupportedLocale,
} from '../../../common/utils/locale.utils';
import {
  normalizeTimePrecision,
  type TimePrecision,
} from '../../feed-items/time-precision';
import {
  MONITOR_FEED_STRICTNESS,
  type MonitorFeedStrictness,
} from '../../monitors/monitor-source-role';
import { developmentTitleLengthRule } from './development-title-length.util';

export const BASELINE_ADMIT_CAP = 150;
/** 基线进展条数上限；超限时按 occurredAt 留新舍旧 */
export const BASELINE_GROUP_CAP = 40;
/** 解析阶段软顶，防止模型一次吐出过多组拖垮后续截断 */
export const BASELINE_GROUP_PARSE_CAP = BASELINE_GROUP_CAP * 2;
/** 创建基线回看窗口：约 90 天 */
export const BASELINE_WINDOW_MS = 90 * 24 * 3600 * 1000;
/**
 * 每个主主体信源单独取的近窗条目上限（按 publishedAt 新→旧）。
 * 按源分额，避免高产转发源挤占共享 PRIMARY_LIMIT，导致其它主源原发帖进不了候选池。
 */
export const PRIMARY_LIMIT_PER_SOURCE = 40;

/**
 * 主信源基线拉取的 feed 过滤条件。
 * Filtered（默认）：排除 social.sourceFeedEligible === false（转发/仅媒体等）；
 * 字段缺失（RSS）或 true（原发）均保留。All：不过滤。
 */
export function primaryBaselineFeedEligibleFilter(
  feedStrictness?: MonitorFeedStrictness | string | null,
): { 'social.sourceFeedEligible': { $ne: false } } | null {
  if (feedStrictness === MONITOR_FEED_STRICTNESS.All) return null;
  return { 'social.sourceFeedEligible': { $ne: false } };
}

/** 从监控字段拼短意图摘要（给整理模型，不塞会话全文） */
export function resolveBaselineIntentSummary(input: {
  title?: string | null;
  topicPrompt?: string | null;
  description?: string | null;
  intentSummary?: string | null;
  maxLen?: number;
}): string {
  const maxLen = Math.min(800, Math.max(80, Math.floor(Number(input.maxLen) || 400)));
  const override = String(input.intentSummary ?? '').trim();
  if (override) return override.slice(0, maxLen);
  const title = String(input.title ?? '').trim();
  const scope = String(input.topicPrompt ?? input.description ?? '')
    .trim()
    .replace(/\s+/g, ' ');
  if (!title && !scope) return '';
  if (!scope) return title.slice(0, maxLen);
  if (!title) return scope.slice(0, maxLen);
  const joined = `${title} — ${scope}`;
  return joined.slice(0, maxLen);
}

export function buildBaselineGroupSystemPrompt(localeRaw?: string | null): string {
  const locale: SupportedLocale = normalizeLocale(localeRaw);
  const lang = LOCALE_OUTPUT_LABEL[locale];
  return [
    '你在给一个刚创建的专题整理近约 90 天已经发生的事。',
    '目录里：数字序号=库内已进场报道（item）；publishedAt 为 ISO 8601 UTC（精确到秒）；后接信源、标题、摘要摘录。',
    '把同一件事收成一条进展。文本里能分开的两次发布必须拆开，例如模型 4.5 和 4.6 是两条。',
    '每条进展的 itemIds 只能填上面的数字序号。',
    'occurredOn：若标题/摘要能推断事件发生瞬时，填 ISO 8601 UTC（须含时分秒，如 2026-03-01T15:30:00.000Z）；无法推断则填空字符串——服务端会用该组证据最早 publishedAt。',
    '不要只填 YYYY-MM-DD（日粒度会被忽略）。不要编造目录与摘要里没有的钟点；事件时刻不应晚于所引用条目的 publishedAt。',
    '不要写序号之外的条目，不要编造标题/摘要里没有的事实。材料不足就少写，不要硬凑 90 天叙事。',
    '若用户消息给出「门禁准则」，视为硬约束：不符合「记/Keep」、命中「丢/Drop」、标题摘要无法核对门槛/切面、或主体相同但切面明显不符的条目，一律不得写成进展。',
    '宽口径信源里的日常流水、未达准则的同类事件、相邻主题噪音，直接跳过；宁少勿滥，空 developments 也优于灌水。',
    '优先覆盖较新发生的事；条目过多时宁可丢掉更早的事件，也不要挤掉近几周的关键进展。',
    `最多 ${BASELINE_GROUP_CAP} 条进展（服务端会按事件时间再截断，保留最新）。conclusion 用一句话概括当前局面；若无合格进展，conclusion 可说明暂无符合准则的事项。`,
    `title、summary、conclusion 必须使用${lang}（locale=${locale}）撰写；专有名词可保留原文。`,
    developmentTitleLengthRule(locale),
    '只返回 JSON：{"conclusion":"...","developments":[{"title":"...","summary":"...","itemIds":["1"],"occurredOn":"2026-03-01T15:30:00.000Z"}]}。',
  ].join('\n');
}

/** 门禁准则截断上限（与 monitor-judge CRITERIA_PROMPT_MAX 对齐量级） */
export const BASELINE_CRITERIA_PROMPT_MAX = 2000;

export function buildBaselineGroupUserPrompt(input: {
  title: string;
  intentSummary: string;
  catalogLines: string[];
  /** 生效门禁准则；有则作为硬约束单独成段，勿并入意图摘要以免截断 */
  criteriaPrompt?: string | null;
}): string {
  const title = String(input.title ?? '').trim() || 'Untitled';
  const intent = String(input.intentSummary ?? '').trim();
  const criteria = String(input.criteriaPrompt ?? '')
    .trim()
    .replace(/\s+/g, ' ')
    .slice(0, BASELINE_CRITERIA_PROMPT_MAX);
  const lines = [`专题：${title}`];
  if (intent) lines.push(`意图摘要：${intent}`);
  if (criteria) lines.push(`门禁准则（硬约束）：${criteria}`);
  return `${lines.join('\n')}\n\n${input.catalogLines.join('\n')}`;
}

export function resolveBaselinePersistLocale(localeRaw?: string | null): SupportedLocale {
  return normalizeLocale(localeRaw ?? FALLBACK_APP_LOCALE);
}

/** 目录行：完整 ISO 发布时间 + 标题 + 摘要摘录（日可从 ISO 推出，勿再裁成日） */
export function formatBaselineCatalogLine(
  index: number,
  row: {
    publishedAt: Date;
    sourceName: string;
    title: string;
    summary?: string | null;
  },
): string {
  const iso =
    row.publishedAt instanceof Date && !Number.isNaN(row.publishedAt.getTime())
      ? row.publishedAt.toISOString()
      : '';
  const src = String(row.sourceName ?? '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80);
  const title = String(row.title ?? '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 180);
  const summary = String(row.summary ?? '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 160);
  const base = `${index} | item | ${iso} | ${src} | ${title}`;
  return summary ? `${base} | ${summary}` : base;
}

export type BaselineGroup = {
  key: string;
  title: string;
  summary: string;
  itemIds: string[];
  /**
   * LLM 推断的事件瞬时 ISO；仅日期或无法解析则为 null（落库改用证据 publishedAt）。
   */
  occurredOn: string | null;
};

/**
 * 解析事件瞬时。仅 YYYY-MM-DD（无钟点）视为无效，避免 UTC 午夜冒充发生时刻。
 */
export function parseBaselineOccurredInstant(raw: unknown): Date | null {
  const s = String(raw ?? '')
    .trim()
    .slice(0, 40);
  if (!s) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
  const d = new Date(s);
  if (Number.isNaN(d.getTime())) return null;
  return d;
}

export type EvidenceTimePoint = {
  publishedAt: Date;
  timePrecision?: TimePrecision | string | null;
};

/** UTC 午夜瞬时：常为「仅有日期」误标成 instant，不得压过真实钟点主戳。 */
export function isUtcMidnightInstant(at: Date): boolean {
  return (
    at instanceof Date &&
    !Number.isNaN(at.getTime()) &&
    at.getUTCHours() === 0 &&
    at.getUTCMinutes() === 0 &&
    at.getUTCSeconds() === 0 &&
    at.getUTCMilliseconds() === 0
  );
}

/** 合并时主戳 / 精度演进：day 不得压过 instant；day→instant 升级；假 instant 午夜不得抢真钟点 */
export function resolveMergePrimaryAt(input: {
  existingAt: Date | null | undefined;
  existingPrecision?: TimePrecision | string | null;
  incomingAt: Date;
  incomingPrecision?: TimePrecision | string | null;
}): { occurredAt: Date; timePrecision: TimePrecision } {
  const incomingPrecision = normalizeTimePrecision(input.incomingPrecision);
  const existingAt =
    input.existingAt instanceof Date && !Number.isNaN(input.existingAt.getTime())
      ? input.existingAt
      : null;
  if (!existingAt) {
    return { occurredAt: input.incomingAt, timePrecision: incomingPrecision };
  }
  const existingPrecision = normalizeTimePrecision(input.existingPrecision);
  const incomingIsMidnight = isUtcMidnightInstant(input.incomingAt);
  const existingIsMidnight = isUtcMidnightInstant(existingAt);
  // 已有真实钟点时，拒绝被「日精度」或「午夜假 instant」拽早
  if (
    existingPrecision === 'instant' &&
    !existingIsMidnight &&
    (incomingPrecision === 'day' || (incomingPrecision === 'instant' && incomingIsMidnight))
  ) {
    return { occurredAt: existingAt, timePrecision: 'instant' };
  }
  if (existingPrecision === 'instant' && incomingPrecision === 'day') {
    return { occurredAt: existingAt, timePrecision: 'instant' };
  }
  if (existingPrecision === 'day' && incomingPrecision === 'instant' && !incomingIsMidnight) {
    return { occurredAt: input.incomingAt, timePrecision: 'instant' };
  }
  const occurredAt = existingAt <= input.incomingAt ? existingAt : input.incomingAt;
  return { occurredAt, timePrecision: existingPrecision };
}

/** 从证据集锚定主戳：instant 优先，day 的 UTC 午夜不得压过真实钟点 */
export function resolvePrimaryAtFromEvidence(
  evidence: EvidenceTimePoint[],
): { occurredAt: Date; timePrecision: TimePrecision } | null {
  const instants: Date[] = [];
  const days: Date[] = [];
  for (const row of evidence) {
    const at = row.publishedAt;
    if (!(at instanceof Date) || Number.isNaN(at.getTime())) continue;
    if (normalizeTimePrecision(row.timePrecision) === 'day') days.push(at);
    else instants.push(at);
  }
  const earliest = (list: Date[]): Date | null => {
    let best: Date | null = null;
    for (const d of list) {
      if (!best || d < best) best = d;
    }
    return best;
  };
  const instantAt = earliest(instants);
  if (instantAt) return { occurredAt: instantAt, timePrecision: 'instant' };
  const dayAt = earliest(days);
  if (dayAt) return { occurredAt: dayAt, timePrecision: 'day' };
  return null;
}

/**
 * 有可靠事件瞬时则用它（且不晚于最早证据发布时间）；
 * 否则用证据主戳（instant 优先于 day）；都没有则 periodEnd。
 */
export function resolveBaselineOccurredAt(input: {
  evidenceTimes?: EvidenceTimePoint[];
  occurredOn: string | null | undefined;
  periodEnd: Date;
}): { occurredAt: Date; timePrecision: TimePrecision; usedPeriodEndFallback: boolean } {
  const evidence: EvidenceTimePoint[] = input.evidenceTimes ?? [];

  const fromEvidence = resolvePrimaryAtFromEvidence(evidence);
  const earliestPub = fromEvidence?.occurredAt ?? null;

  const inferred = parseBaselineOccurredInstant(input.occurredOn);
  if (inferred) {
    if (earliestPub && inferred > earliestPub) {
      return {
        occurredAt: earliestPub,
        timePrecision: fromEvidence!.timePrecision,
        usedPeriodEndFallback: false,
      };
    }
    return { occurredAt: inferred, timePrecision: 'instant', usedPeriodEndFallback: false };
  }
  if (fromEvidence) {
    return {
      occurredAt: fromEvidence.occurredAt,
      timePrecision: fromEvidence.timePrecision,
      usedPeriodEndFallback: false,
    };
  }
  return {
    occurredAt: input.periodEnd,
    timePrecision: 'instant',
    usedPeriodEndFallback: true,
  };
}

/** 模型只能引用目录里的数字序号；同一条目归先出现的进展。不在此按时间截断。 */
export function normalizeBaselineGroups(
  raw: unknown,
  indexToItemId: Map<string, string>,
): BaselineGroup[] {
  const developments = Array.isArray(raw)
    ? raw
    : raw && typeof raw === 'object' && Array.isArray((raw as { developments?: unknown }).developments)
      ? (raw as { developments: unknown[] }).developments
      : [];
  const usedItems = new Set<string>();
  const out: BaselineGroup[] = [];
  for (const row of developments) {
    if (out.length >= BASELINE_GROUP_PARSE_CAP) break;
    if (!row || typeof row !== 'object') continue;
    const rec = row as {
      key?: unknown;
      title?: unknown;
      summary?: unknown;
      itemIds?: unknown;
      occurredOn?: unknown;
    };
    const title = String(rec.title ?? '').trim().slice(0, 300);
    const summary = String(rec.summary ?? '').trim().slice(0, 4000);
    if (!title || !summary) continue;
    const itemIds: string[] = [];
    const ids = Array.isArray(rec.itemIds) ? rec.itemIds : [];
    for (const id of ids) {
      const token = String(id).trim();
      const itemId = indexToItemId.get(token);
      if (!itemId) continue;
      if (usedItems.has(itemId)) continue;
      usedItems.add(itemId);
      itemIds.push(itemId);
    }
    if (!itemIds.length) continue;
    const occurredInstant = parseBaselineOccurredInstant(rec.occurredOn);
    const occurredOn = occurredInstant ? occurredInstant.toISOString() : null;
    const explicitKey =
      rec.key !== undefined && rec.key !== null
        ? String(rec.key)
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/^-|-$/g, '')
            .slice(0, 48)
        : '';
    out.push({
      key: explicitKey || `ev-${itemIds[0]}`,
      title,
      summary,
      itemIds,
      occurredOn,
    });
  }
  return out;
}

export type BaselineCatchupAttachment = {
  developmentId: string;
  itemIds: string[];
};

export function buildBaselineCatchupSystemPrompt(localeRaw?: string | null): string {
  const locale: SupportedLocale = normalizeLocale(localeRaw);
  const lang = LOCALE_OUTPUT_LABEL[locale];
  return [
    '你在为一个刚创建的专题补充整理首次同步到位的新信源近约 90 天历史动态。',
    '用户消息上方 E1..EN 是该专题已整理出的进展（只读）；下方数字序号 1..M 是刚同步的新信源条目。',
    '若新条目只是已有进展 E_k 的同一事件/重复报道，请归入 attach（只关联证据，不新建重复进展）。',
    '只有已有进展尚未覆盖、且严格符合门禁准则「记/Keep」的独立新事件，才放入 developments。',
    '不符合门禁准则、命中「丢/Drop」、日常流水或无关噪音一律跳过。',
    'occurredOn：若标题/摘要能推断事件发生瞬时，填 ISO 8601 UTC（须含时分秒）；无法推断填空字符串，严禁只填 YYYY-MM-DD。',
    `developments 的 title、summary 必须使用${lang}（locale=${locale}）撰写；专有名词可保留原文。`,
    developmentTitleLengthRule(locale),
    '只返回 JSON：{"attach":[{"existingId":"E1","itemIds":["1"]}],"developments":[{"key":"ev-slug","title":"...","summary":"...","itemIds":["2"],"occurredOn":""}]}。',
  ].join('\n');
}

export function buildBaselineCatchupUserPrompt(input: {
  title: string;
  intentSummary: string;
  criteriaPrompt?: string | null;
  existingLines: string[];
  catalogLines: string[];
}): string {
  const title = String(input.title ?? '').trim() || 'Untitled';
  const intent = String(input.intentSummary ?? '').trim();
  const criteria = String(input.criteriaPrompt ?? '')
    .trim()
    .replace(/\s+/g, ' ')
    .slice(0, BASELINE_CRITERIA_PROMPT_MAX);
  const header = [`专题：${title}`];
  if (intent) header.push(`意图摘要：${intent}`);
  if (criteria) header.push(`门禁准则（硬约束）：${criteria}`);
  return [
    header.join('\n'),
    `已有进展：\n${input.existingLines.join('\n')}`,
    `新同步候选条目：\n${input.catalogLines.join('\n')}`,
  ].join('\n\n');
}

export function normalizeBaselineCatchupOutput(
  raw: unknown,
  existingTokenToId: Map<string, string>,
  indexToItemId: Map<string, string>,
): { attachments: BaselineCatchupAttachment[]; groups: BaselineGroup[] } {
  const usedItems = new Set<string>();
  const attachByDevId = new Map<string, string[]>();

  const rawAttach =
    raw && typeof raw === 'object' && Array.isArray((raw as { attach?: unknown }).attach)
      ? (raw as { attach: unknown[] }).attach
      : [];
  for (const row of rawAttach) {
    if (!row || typeof row !== 'object') continue;
    const rec = row as { existingId?: unknown; itemIds?: unknown };
    const devId = existingTokenToId.get(String(rec.existingId ?? '').trim());
    if (!devId) continue;
    const ids = Array.isArray(rec.itemIds) ? rec.itemIds : [];
    const collected = attachByDevId.get(devId) ?? [];
    for (const id of ids) {
      const itemId = indexToItemId.get(String(id).trim());
      if (!itemId || usedItems.has(itemId)) continue;
      usedItems.add(itemId);
      collected.push(itemId);
    }
    if (collected.length) {
      attachByDevId.set(devId, collected);
    }
  }

  const remainingIndex = new Map<string, string>();
  for (const [token, itemId] of indexToItemId.entries()) {
    if (!usedItems.has(itemId)) remainingIndex.set(token, itemId);
  }
  const groups = normalizeBaselineGroups(raw, remainingIndex);
  const attachments: BaselineCatchupAttachment[] = [];
  for (const [developmentId, itemIds] of attachByDevId.entries()) {
    attachments.push({ developmentId, itemIds });
  }
  return { attachments, groups };
}

type BaselineGroupTimeSource = {
  publishedAt: Date;
  timePrecision?: TimePrecision | string | null;
};

/**
 * 超 BASELINE_GROUP_CAP 时按主戳 occurredAt 降序保留最新；不足上限则原样返回。
 */
export function selectNewestBaselineGroups(
  groups: BaselineGroup[],
  evidenceById: Map<string, BaselineGroupTimeSource>,
  periodEnd: Date,
  cap: number = BASELINE_GROUP_CAP,
): BaselineGroup[] {
  if (groups.length <= cap) return groups;
  const ranked = groups.map((group, index) => {
    const evidenceTimes = group.itemIds
      .map((id) => evidenceById.get(id))
      .filter((row): row is BaselineGroupTimeSource => !!row);
    const { occurredAt } = resolveBaselineOccurredAt({
      evidenceTimes,
      occurredOn: group.occurredOn,
      periodEnd,
    });
    return { group, occurredAt, index };
  });
  ranked.sort((a, b) => {
    const dt = b.occurredAt.getTime() - a.occurredAt.getTime();
    if (dt !== 0) return dt;
    return a.index - b.index;
  });
  return ranked.slice(0, cap).map((row) => row.group);
}
