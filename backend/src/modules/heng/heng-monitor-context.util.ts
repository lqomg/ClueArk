import { MONITOR_SOURCE_ROLE } from '../monitors/monitor-source-role';

/** Lightweight list row for list_my_monitors / dedupe */
export type HengMonitorListItem = {
  monitorId: string;
  title: string;
  trackMode: string;
  notifyPolicy: string;
  productStatus: string;
  baselineStatus: string;
  sourceCoverageStatus: string;
  sourceCount: number;
  updatedAt: string | null;
};

/** Single-monitor metadata for session or get_monitor_detail */
export type HengMonitorDetail = HengMonitorListItem & {
  description: string;
  criteriaPrompt: string;
  entities: string[];
  focus: string[];
  exclude: string[];
  primarySources: Array<{ sourceId: string; displayName: string }>;
  referenceSources: Array<{ sourceId: string; displayName: string }>;
  attached?: boolean;
};

type SourceBindingLike = {
  sourceId?: unknown;
  role?: unknown;
};

type MonitorDocLike = {
  _id?: unknown;
  title?: unknown;
  description?: unknown;
  trackMode?: unknown;
  notifyPolicy?: unknown;
  productStatus?: unknown;
  baselineStatus?: unknown;
  sourceCoverageStatus?: unknown;
  sourceIds?: unknown[];
  sourceBindings?: SourceBindingLike[];
  entities?: unknown[];
  topicScope?: { focus?: unknown[]; exclude?: unknown[] };
  judge?: { criteriaPrompt?: unknown };
  updatedAt?: Date | string | null;
};

function asString(value: unknown, max: number): string {
  return String(value ?? '').trim().slice(0, max);
}

function asStringList(value: unknown, maxItems: number, maxLen: number): string[] {
  if (!Array.isArray(value)) return [];
  const out: string[] = [];
  for (const item of value) {
    const text = asString(item, maxLen);
    if (!text) continue;
    out.push(text);
    if (out.length >= maxItems) break;
  }
  return out;
}

export function toHengMonitorListItem(doc: MonitorDocLike): HengMonitorListItem {
  const sourceIds = Array.isArray(doc.sourceIds) ? doc.sourceIds : [];
  const updatedAt =
    doc.updatedAt instanceof Date
      ? doc.updatedAt.toISOString()
      : typeof doc.updatedAt === 'string' && doc.updatedAt
        ? doc.updatedAt
        : null;
  return {
    monitorId: String(doc._id ?? ''),
    title: asString(doc.title, 200),
    trackMode: asString(doc.trackMode, 32) || 'state_change',
    notifyPolicy: asString(doc.notifyPolicy, 32) || 'important',
    productStatus: asString(doc.productStatus, 64),
    baselineStatus: asString(doc.baselineStatus, 32) || 'ready',
    sourceCoverageStatus: asString(doc.sourceCoverageStatus, 32) || 'ready',
    sourceCount: sourceIds.length,
    updatedAt,
  };
}

export function toHengMonitorDetail(
  doc: MonitorDocLike,
  nameById: Map<string, string>,
): HengMonitorDetail {
  const base = toHengMonitorListItem(doc);
  const bindings = Array.isArray(doc.sourceBindings) ? doc.sourceBindings : [];
  const primarySources: HengMonitorDetail['primarySources'] = [];
  const referenceSources: HengMonitorDetail['referenceSources'] = [];
  for (const binding of bindings) {
    const sourceId = String(binding?.sourceId ?? '');
    if (!sourceId) continue;
    const displayName = (nameById.get(sourceId) || sourceId).slice(0, 120);
    const role = String(binding?.role ?? '');
    const row = { sourceId, displayName };
    if (role === MONITOR_SOURCE_ROLE.PrimarySubjectFeed) {
      if (primarySources.length < 12) primarySources.push(row);
    } else if (referenceSources.length < 20) {
      referenceSources.push(row);
    }
  }
  // Without bindings, fall back: all sourceIds go to reference
  if (!bindings.length && Array.isArray(doc.sourceIds)) {
    for (const raw of doc.sourceIds) {
      const sourceId = String(raw ?? '');
      if (!sourceId) continue;
      if (referenceSources.length >= 20) break;
      referenceSources.push({
        sourceId,
        displayName: (nameById.get(sourceId) || sourceId).slice(0, 120),
      });
    }
  }
  return {
    ...base,
    description: asString(doc.description, 800),
    criteriaPrompt: asString(doc.judge?.criteriaPrompt, 2000),
    entities: asStringList(doc.entities, 15, 80),
    focus: asStringList(doc.topicScope?.focus, 8, 80),
    exclude: asStringList(doc.topicScope?.exclude, 8, 80),
    primarySources,
    referenceSources,
  };
}

/** Compress to one-line block for transcript system note (token control) */
export function formatHengMonitorDetailBlock(detail: HengMonitorDetail): string {
  const primary = detail.primarySources
    .map((s) => `${s.displayName}(${s.sourceId})`)
    .join('; ');
  const refs = detail.referenceSources
    .slice(0, 8)
    .map((s) => s.displayName)
    .join('; ');
  const moreRefs =
    detail.referenceSources.length > 8
      ? ` +${detail.referenceSources.length - 8} more`
      : '';
  return [
    `monitorId=${detail.monitorId}`,
    `title=${detail.title}`,
    `trackMode=${detail.trackMode}`,
    `notifyPolicy=${detail.notifyPolicy}`,
    `productStatus=${detail.productStatus}`,
    `baselineStatus=${detail.baselineStatus}`,
    `sourceCoverageStatus=${detail.sourceCoverageStatus}`,
    `sourceCount=${detail.sourceCount}`,
    `entities=${detail.entities.join(' | ') || '(none)'}`,
    `focus=${detail.focus.join(' | ') || '(none)'}`,
    `exclude=${detail.exclude.join(' | ') || '(none)'}`,
    `description=${detail.description || '(empty)'}`,
    `criteriaPrompt=${detail.criteriaPrompt || '(empty)'}`,
    `primarySources=${primary || '(none)'}`,
    `referenceSources=${refs || '(none)'}${moreRefs}`,
  ].join('\n');
}
