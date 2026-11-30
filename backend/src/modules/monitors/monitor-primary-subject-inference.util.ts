import {
  MONITOR_SOURCE_ROLE,
  type NormalizedMonitorSourceBinding,
} from './monitor-source-role';
import { isWeakPrimaryCandidate } from './monitor-weak-primary.util';

export type PrimarySubjectInferenceSource = {
  id: string;
  kind: string;
  displayName: string;
  screenName?: string;
  url?: string;
  note?: string;
};

export type PrimarySubjectInferenceContext = {
  title: string;
  description: string;
  topicPrompt: string;
  keywords: string[];
  entities: string[];
};

const SUBJECT_FEED_INTENT =
  /发言|贴文|推文|动态|语录|表述|原帖|原贴|推特|x账号|x\s*账号|truth\s*social|statement|posts?|tweets?|updates?|feed|social\s+media|社交媒体/i;

/** Do not infer primary_subject_feed when account is clearly repost/archive/commentary/fan mirror. */
const SECONDARY_ACCOUNT_HINT =
  /\b(commentary|archive|archived|repost|reposts|mirror|tracker|fan|parody|unofficial|bot|daily\s*posts?|posts?\s+from)\b|转载|搬运|归档|存档|粉丝|非官方/i;

/** Platform names alone must not drive source-name-vs-entity match (avoid Truth Social in name → false primary). */
const PLATFORM_TOKENS = new Set([
  'truthsocial',
  'twitter',
  'xcom',
  'weibo',
  'telegram',
  'youtube',
  'facebook',
  'instagram',
  'threads',
  'reddit',
  'substack',
]);

function compactToken(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9\u4e00-\u9fff]/g, '');
}

function isPlatformOnlyToken(compact: string): boolean {
  return PLATFORM_TOKENS.has(compact);
}

export function isLikelySecondarySocialSource(source: PrimarySubjectInferenceSource): boolean {
  const text = `${source.displayName ?? ''} ${source.screenName ?? ''}`;
  return SECONDARY_ACCOUNT_HINT.test(text);
}

function sourceLabels(source: PrimarySubjectInferenceSource): string[] {
  const labels = new Set<string>();
  const displayName = source.displayName.trim();
  const screenName = (source.screenName ?? '').replace(/^@/, '').trim();
  if (displayName) labels.add(displayName);
  if (screenName) labels.add(screenName);
  return [...labels];
}

function monitorText(context: PrimarySubjectInferenceContext): string {
  return [context.title, context.description, context.topicPrompt, ...context.keywords, ...context.entities]
    .filter(Boolean)
    .join('\n');
}

function hasSubjectFeedIntent(context: PrimarySubjectInferenceContext): boolean {
  return SUBJECT_FEED_INTENT.test(monitorText(context));
}

function labelMatchesMonitor(label: string, context: PrimarySubjectInferenceContext): boolean {
  const labelCompact = compactToken(label);
  if (!labelCompact || labelCompact.length < 3 || isPlatformOnlyToken(labelCompact)) return false;

  const haystack = compactToken(monitorText(context));
  if (haystack.includes(labelCompact)) return true;

  for (const entity of context.entities) {
    const entityCompact = compactToken(entity);
    if (!entityCompact || isPlatformOnlyToken(entityCompact)) continue;
    if (entityCompact === labelCompact) return true;
    if (entityCompact.length >= 3 && labelCompact.includes(entityCompact)) return true;
    if (labelCompact.length >= 4 && entityCompact.includes(labelCompact)) return true;
  }

  for (const keyword of context.keywords) {
    const keywordCompact = compactToken(keyword);
    if (!keywordCompact || isPlatformOnlyToken(keywordCompact)) continue;
    if (keywordCompact === labelCompact) return true;
    if (keywordCompact.length >= 4 && labelCompact.includes(keywordCompact)) return true;
  }

  return false;
}

export function shouldInferPrimarySubjectFeed(
  context: PrimarySubjectInferenceContext,
  source: PrimarySubjectInferenceSource,
): boolean {
  if (source.kind !== 'social') return false;
  if (isLikelySecondarySocialSource(source)) return false;
  if (
    isWeakPrimaryCandidate({
      displayName: source.displayName,
      url: source.url,
      note: source.note,
    })
  ) {
    return false;
  }
  if (!hasSubjectFeedIntent(context)) return false;
  return sourceLabels(source).some((label) => labelMatchesMonitor(label, context));
}

export function applyPrimarySubjectFeedInference(
  bindings: NormalizedMonitorSourceBinding[],
  sources: PrimarySubjectInferenceSource[],
  context: PrimarySubjectInferenceContext,
): NormalizedMonitorSourceBinding[] {
  const sourceById = new Map(sources.map((source) => [source.id, source]));
  return bindings.map((binding) => {
    if (binding.role !== MONITOR_SOURCE_ROLE.Reference) return binding;
    const source = sourceById.get(binding.sourceId);
    if (!source || !shouldInferPrimarySubjectFeed(context, source)) return binding;
    return {
      ...binding,
      role: MONITOR_SOURCE_ROLE.PrimarySubjectFeed,
    };
  });
}

export function mergeBindingsWithInference(
  bindings: NormalizedMonitorSourceBinding[],
  sources: PrimarySubjectInferenceSource[],
  context: PrimarySubjectInferenceContext,
): NormalizedMonitorSourceBinding[] {
  return applyPrimarySubjectFeedInference(bindings, sources, context);
}
