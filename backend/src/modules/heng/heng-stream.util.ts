import { randomUUID } from 'crypto';
import {
  FALLBACK_APP_LOCALE,
  type SupportedLocale,
} from '../../common/utils/locale.utils';
import type { HengQuestion } from './heng-questions.util';
import {
  HENG_ACTIVITY_ENTITY_ID_MAX,
  HENG_ACTIVITY_ENTITY_KIND_MAX,
  HENG_ACTIVITY_ENTITY_LABEL_MAX,
  HENG_ACTIVITY_ID_MAX,
  HENG_ACTIVITY_LINK_TITLE_MAX,
  HENG_ACTIVITY_QUERY_MAX,
  HENG_ACTIVITY_SUMMARY_MAX,
  HENG_ACTIVITY_TOOL_MAX,
  HENG_ACTIVITY_URL_MAX,
} from './heng-session.limits';
import { hengActivitySummary, hengToolErrorLabel } from './heng-ui-copy';

export { HENG_ACTIVITY_LINK_TITLE_MAX } from './heng-session.limits';

export type HengActivityLink = { title: string; url: string };

function linkTitle(raw: unknown, fallbackUrl = ''): string {
  const text = String(raw ?? '').trim() || fallbackUrl;
  return text.slice(0, HENG_ACTIVITY_LINK_TITLE_MAX);
}

export type HengActivityEntity = {
  id: string;
  label: string;
  avatarUrl: string;
  kind: string;
};

export type HengActivity = {
  id: string;
  tool: string;
  phase: 'start' | 'done';
  query: string;
  url: string;
  links: HengActivityLink[];
  entities: HengActivityEntity[];
  summary: string;
  ok: boolean;
};

export type HengStreamEvent =
  | { type: 'delta'; text: string }
  | { type: 'activity'; activity: HengActivity }
  | { type: 'questions'; questions: HengQuestion[] };

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' ? (value as Record<string, unknown>) : null;
}

function parseMaybeJson(value: unknown): unknown {
  if (typeof value !== 'string') return value;
  const text = value.trim();
  if (!text.startsWith('{') && !text.startsWith('[')) return value;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return value;
  }
}

function unwrapToolOutput(value: unknown): unknown {
  const parsed = parseMaybeJson(value);
  const row = asRecord(parsed);
  if (row && row.type === 'text' && typeof row.text === 'string') {
    return parseMaybeJson(row.text);
  }
  return parsed;
}

export function textDeltaFromModelEvent(data: unknown): string {
  const row = asRecord(data);
  if (!row) return '';
  if (typeof row.delta === 'string') {
    const type = String(row.type ?? '');
    if (
      type.includes('output_text') ||
      type.includes('text.delta') ||
      type === 'response.output_text.delta'
    ) {
      return row.delta;
    }
  }
  const choices = row.choices;
  if (Array.isArray(choices)) {
    const first = asRecord(choices[0]);
    const delta = asRecord(first?.delta);
    if (typeof delta?.content === 'string') return delta.content;
  }
  return '';
}

function httpUrl(value: unknown): string {
  const url = String(value ?? '').trim();
  if (!/^https?:\/\//i.test(url)) return '';
  return url.slice(0, HENG_ACTIVITY_URL_MAX);
}

const LINK_WALK_SKIP = new Set([
  'snippet',
  'summary',
  'text',
  'content',
  'html',
  'description',
]);

function collectLinks(
  value: unknown,
  out: HengActivityLink[],
  cap: number,
  depth = 0,
) {
  if (out.length >= cap || value == null || depth > 4) return;
  if (Array.isArray(value)) {
    for (const item of value) {
      collectLinks(item, out, cap, depth + 1);
      if (out.length >= cap) return;
    }
    return;
  }
  const row = asRecord(value);
  if (!row) return;
  const url = httpUrl(row.url ?? row.link);
  if (url && !out.some((link) => link.url === url)) {
    out.push({
      title: linkTitle(row.title ?? row.name, url),
      url,
    });
  }
  for (const [key, child] of Object.entries(row)) {
    if (LINK_WALK_SKIP.has(key) || child == null || typeof child !== 'object') {
      continue;
    }
    collectLinks(child, out, cap, depth + 1);
  }
}

function collectEntities(parsed: unknown): HengActivityEntity[] {
  const row = asRecord(parsed);
  if (!row) return [];
  const bound = Array.isArray(row.bound)
    ? row.bound
    : Array.isArray(row.candidates)
      ? row.candidates
      : [];
  const out: HengActivityEntity[] = [];
  for (const item of bound) {
    const ent = asRecord(item);
    if (!ent) continue;
    const label = String(ent.displayName ?? ent.label ?? ent.name ?? '').trim();
    if (!label) continue;
    out.push({
      id: String(ent.sourceId ?? ent.id ?? '').slice(0, HENG_ACTIVITY_ENTITY_ID_MAX),
      label: label.slice(0, HENG_ACTIVITY_ENTITY_LABEL_MAX),
      avatarUrl: String(ent.avatarUrl ?? '').trim().slice(0, HENG_ACTIVITY_URL_MAX),
      kind: String(ent.kind ?? '').trim().slice(0, HENG_ACTIVITY_ENTITY_KIND_MAX),
    });
    if (out.length >= 12) break;
  }
  return out;
}

function summarizeToolOutput(
  tool: string,
  parsed: unknown,
  links: HengActivityLink[],
  entities: HengActivityEntity[],
  locale: SupportedLocale,
): {
  summary: string;
  ok: boolean;
  url: string;
} {
  const row = asRecord(parsed);
  const errorCode = row && typeof row.error === 'string' ? row.error.trim() : '';
  const ok = row ? row.ok !== false && !errorCode : true;
  const errLabel = errorCode ? hengToolErrorLabel(locale, errorCode) : '';

  if (tool === 'recommend_sources') {
    if (!ok) {
      return {
        summary: hengActivitySummary(locale, 'recommend_failed', { summary: errLabel }),
        ok: false,
        url: '',
      };
    }
    const n = entities.length;
    if (n <= 0) {
      const rowCandidates = Array.isArray(row?.candidates) ? row.candidates.length : 0;
      if (rowCandidates <= 0) {
        return { summary: hengActivitySummary(locale, 'recommend_none'), ok: false, url: '' };
      }
      return {
        summary: hengActivitySummary(locale, 'recommend_found', { n: rowCandidates }),
        ok: true,
        url: '',
      };
    }
    return { summary: hengActivitySummary(locale, 'recommend_found', { n }), ok: true, url: '' };
  }

  if (tool === 'organize_baseline') {
    if (!ok) {
      return {
        summary: hengActivitySummary(locale, 'baseline_failed', {
          summary: errLabel || String(row?.summary ?? '').trim(),
        }),
        ok: false,
        url: '',
      };
    }
    const summary = String(row?.summary ?? '').trim();
    return {
      summary: summary || hengActivitySummary(locale, 'baseline_done_fallback'),
      ok: true,
      url: '',
    };
  }

  if (tool === 'bind_sources') {
    if (!ok) {
      return {
        summary: hengActivitySummary(locale, 'bind_failed', { summary: errLabel }),
        ok: false,
        url: '',
      };
    }
    const n = entities.length;
    if (n <= 0) {
      return { summary: hengActivitySummary(locale, 'bind_none'), ok: false, url: '' };
    }
    const coverage = String(row?.sourceCoverageStatus ?? '').trim();
    const weak = coverage === 'weak' || coverage === 'no_sources';
    return {
      summary: hengActivitySummary(locale, weak ? 'bind_ok_weak' : 'bind_ok', { n }),
      ok: true,
      url: '',
    };
  }

  if (tool === 'suggest_source') {
    if (!ok) {
      return {
        summary: hengActivitySummary(locale, 'suggest_failed', { summary: errLabel }),
        ok: false,
        url: '',
      };
    }
    const kind = String(row?.kind ?? '').trim();
    const items = typeof row?.itemCount === 'number' ? row.itemCount : null;
    if (row?.duplicate === true) {
      return {
        summary: kind
          ? hengActivitySummary(locale, 'suggest_duplicate_kind', { kind })
          : hengActivitySummary(locale, 'suggest_duplicate'),
        ok: true,
        url: '',
      };
    }
    if (items != null && items > 0) {
      return {
        summary: hengActivitySummary(locale, 'suggest_items', { n: items }),
        ok: true,
        url: '',
      };
    }
    return {
      summary: kind
        ? hengActivitySummary(locale, 'suggest_ok_kind', { kind })
        : hengActivitySummary(locale, 'suggest_ok'),
      ok: true,
      url: '',
    };
  }
  if (tool === 'upsert_monitor') {
    if (!ok) {
      return {
        summary: hengActivitySummary(locale, 'upsert_failed', { summary: errLabel }),
        ok: false,
        url: '',
      };
    }
    const title = String(row?.title ?? '').trim();
    return {
      summary: title
        ? hengActivitySummary(locale, 'upsert_titled', { title })
        : hengActivitySummary(locale, 'upsert_ok'),
      ok: true,
      url: '',
    };
  }

  if (tool === 'list_my_monitors') {
    if (!ok) {
      return {
        summary: errLabel || hengActivitySummary(locale, 'list_monitors_none'),
        ok: false,
        url: '',
      };
    }
    const n =
      typeof row?.count === 'number'
        ? row.count
        : Array.isArray(row?.monitors)
          ? row.monitors.length
          : 0;
    return {
      summary:
        n > 0
          ? hengActivitySummary(locale, 'list_monitors_found', { n })
          : hengActivitySummary(locale, 'list_monitors_none'),
      ok: true,
      url: '',
    };
  }

  if (tool === 'get_monitor_detail') {
    if (!ok) {
      return {
        summary: hengActivitySummary(locale, 'get_monitor_failed', { summary: errLabel }),
        ok: false,
        url: '',
      };
    }
    const title = String(row?.title ?? '').trim();
    return {
      summary:
        row?.attached === true
          ? hengActivitySummary(locale, 'get_monitor_attached', { title })
          : hengActivitySummary(locale, 'get_monitor_ok', { title }),
      ok: true,
      url: '',
    };
  }

  if (tool === 'get_monitor_recent_developments') {
    if (!ok) {
      return {
        summary: hengActivitySummary(locale, 'developments_failed', { summary: errLabel }),
        ok: false,
        url: '',
      };
    }
    const title = String(row?.title ?? '').trim();
    const n =
      typeof row?.count === 'number'
        ? row.count
        : Array.isArray(row?.developments)
          ? row.developments.length
          : 0;
    return {
      summary:
        n > 0
          ? hengActivitySummary(locale, 'developments_found', { n, title })
          : hengActivitySummary(locale, 'developments_none', { title }),
      ok: true,
      url: '',
    };
  }

  if (!ok && errorCode) {
    return { summary: errLabel, ok: false, url: '' };
  }
  if (links.length) {
    return {
      summary: hengActivitySummary(locale, 'results_count', { n: links.length }),
      ok,
      url: links[0]?.url ?? '',
    };
  }
  if (typeof parsed === 'string' && parsed.trim()) {
    return {
      summary: parsed.trim().slice(0, HENG_ACTIVITY_SUMMARY_MAX),
      ok,
      url: '',
    };
  }
  return { summary: '', ok, url: '' };
}

export function activityFromToolCall(item: { rawItem?: unknown }): HengActivity {
  const raw = asRecord(item.rawItem) ?? {};
  const args = asRecord(parseMaybeJson(raw.arguments)) ?? {};
  const query = String(args.query ?? args.title ?? '').trim().slice(0, HENG_ACTIVITY_QUERY_MAX);
  const url = httpUrl(args.url);
  return {
    id: String(raw.callId ?? raw.id ?? randomUUID()).slice(0, HENG_ACTIVITY_ID_MAX),
    tool: String(raw.name ?? 'tool').slice(0, HENG_ACTIVITY_TOOL_MAX),
    phase: 'start',
    query,
    url,
    links: url ? [{ title: linkTitle(url), url }] : [],
    entities: [],
    summary: '',
    ok: true,
  };
}

export function activityFromToolOutput(
  item: { rawItem?: unknown; output?: unknown },
  previous: HengActivity | undefined,
  locale: SupportedLocale = FALLBACK_APP_LOCALE,
): HengActivity {
  const raw = asRecord(item.rawItem) ?? {};
  const parsed = unwrapToolOutput(item.output ?? raw.output);
  const links: HengActivityLink[] = [];
  collectLinks(parsed, links, 6);
  const entities = collectEntities(parsed);
  const tool = previous?.tool ?? String(raw.name ?? 'tool').slice(0, HENG_ACTIVITY_TOOL_MAX);
  const detail = summarizeToolOutput(tool, parsed, links, entities, locale);
  const id = String(raw.callId ?? raw.id ?? previous?.id ?? randomUUID()).slice(0, HENG_ACTIVITY_ID_MAX);
  return {
    id,
    tool,
    phase: 'done',
    query: previous?.query ?? '',
    url: detail.url || previous?.url || '',
    links: links.length ? links : previous?.links ?? [],
    entities,
    summary: detail.summary.slice(0, HENG_ACTIVITY_SUMMARY_MAX),
    ok: detail.ok,
  };
}
