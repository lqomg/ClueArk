import { Types } from 'mongoose';
import {
  MONITOR_PRODUCT_STATUSES,
  type MonitorDocument,
  type MonitorProductStatus,
} from './schemas/monitor.schema';
import {
  resolveMonitorSourceCoverageStatus,
  type MonitorSourceCoverageStatus,
} from './monitor-source-coverage.util';
import {
  normalizeMonitorSourceBindings,
  type NormalizedMonitorSourceBinding,
} from './monitor-source-role';
import { normalizeTopicScope, type MonitorTopicScope } from './topic-scope.util';
import type { MonitorJudgeSettings } from './monitor-judge.types';
import { normalizeMonitorJudge } from './monitor-judge.util';
import { normalizeSemanticFacets, type MonitorSemanticFacet } from './monitor-semantic.util';
import { normalizePublicMonitorCategory, type PublicMonitorCategory } from './public-monitor-category';
import {
  normalizeMonitorTrackMode,
  normalizeMonitorNotifyPolicy,
  type MonitorTrackMode,
  type MonitorNotifyPolicy,
} from './monitor-track.types';

export type MonitorPublic = {
  id: string;
  title: string;
  description: string;
  topicPrompt: string;
  topicScope: MonitorTopicScope;
  keywords: string[];
  entities: string[];
  sourceIds: string[];
  sourceBindings: NormalizedMonitorSourceBinding[];
  /** 时间线最低余弦相似度（0～1），存库默认 0.45 */
  minCosine: number;
  /** 终审配置（LLM author） */
  judge: MonitorJudgeSettings;
  /** 创建时评判提示词默认快照 */
  criteriaPromptDefault: string;
  /** 遗留产品类型 slug（衡创建不再写入；旧文档可能仍有值） */
  monitorType: string;
  semanticFacets: MonitorSemanticFacet[];
  /** 官方共享监控 */
  isOfficial: boolean;
  /** 当前浏览者是否为专题属主（访客/非属主为 false） */
  isOwner: boolean;
  publicCategory: PublicMonitorCategory;
  /** 是否暂停（官方） */
  pausedAt: string | null;
  /** 订阅者视角：订阅时刻（ISO）；自有监控为 null */
  subscribedAt?: string | null;
  /** 订阅者视角：是否静音 */
  subscriptionMuted?: boolean | null;
  /** 自建：是否发即时邮件（Pro） */
  emailOnDevelopmentUpdate?: boolean;
  /** 订阅者视角：进展更新时是否系统推送 */
  subscriptionPushOnDevelopmentUpdate?: boolean | null;
  /** 订阅者视角：是否发即时邮件（Pro） */
  subscriptionEmailOnDevelopmentUpdate?: boolean | null;
  /** 衡生成的专题封面公开 URL */
  coverImageUrl: string;
  trackMode: MonitorTrackMode;
  notifyPolicy: MonitorNotifyPolicy;
  createdAt: Date;
  updatedAt: Date;
  productStatus: MonitorProductStatus;
};

/** 非属主读路径：清空私有研判配置与提醒开关，避免分享链泄露主人偏好。 */
export function redactMonitorForNonOwner(pub: MonitorPublic): MonitorPublic {
  return {
    ...pub,
    judge: {
      ...pub.judge,
      criteriaPrompt: '',
    },
    criteriaPromptDefault: '',
    semanticFacets: [],
    emailOnDevelopmentUpdate: false,
  };
}

export function normalizeSourceCoverageStatusValue(
  raw: unknown,
  sourceCount: number,
): MonitorSourceCoverageStatus {
  const v = typeof raw === 'string' ? raw.trim() : '';
  if (v === 'ready' || v === 'weak' || v === 'no_sources') return v;
  return resolveMonitorSourceCoverageStatus(sourceCount);
}

export function serializeMonitorPublic(
  doc: MonitorDocument | Record<string, unknown>,
  defaultMinCosine: number,
): MonitorPublic {
  const d = doc as Record<string, unknown>;
  const ids = (d.sourceIds as Types.ObjectId[] | undefined) ?? [];
  const sourceIds = ids.map((x) => String(x));
  const sourceBindings = normalizeMonitorSourceBindings(d.sourceBindings, sourceIds);
  const mc = d.minCosine;
  const minCosine =
    typeof mc === 'number' && Number.isFinite(mc) ? Math.min(1, Math.max(0, mc)) : defaultMinCosine;
  const kw = d.keywords;
  const ent = d.entities;
  const keywords = Array.isArray(kw) ? kw.map((x) => String(x).trim()).filter(Boolean).slice(0, 40) : [];
  const entities = Array.isArray(ent) ? ent.map((x) => String(x).trim()).filter(Boolean).slice(0, 40) : [];
  return {
    id: String(d._id),
    title: String(d.title ?? ''),
    description: String(d.description ?? ''),
    topicPrompt: String(d.topicPrompt ?? ''),
    topicScope: normalizeTopicScope(d.topicScope),
    keywords,
    entities,
    sourceIds,
    sourceBindings,
    minCosine,
    judge: normalizeMonitorJudge(d.judge as Partial<MonitorJudgeSettings> | undefined),
    criteriaPromptDefault: String(d.criteriaPromptDefault ?? '').slice(0, 2000),
    monitorType: String(d.monitorType ?? '').trim(),
    semanticFacets: normalizeSemanticFacets(d.semanticFacets),
    isOfficial: Boolean(d.isOfficial),
    isOwner: false,
    publicCategory: normalizePublicMonitorCategory(d.publicCategory),
    emailOnDevelopmentUpdate: Boolean(d.emailOnDevelopmentUpdate),
    pausedAt: isoOrNull(d.pausedAt),
    coverImageUrl: String(d.coverImageUrl ?? '').trim(),
    trackMode: normalizeMonitorTrackMode(d.trackMode),
    notifyPolicy: normalizeMonitorNotifyPolicy(d.notifyPolicy),
    createdAt: d.createdAt as Date,
    updatedAt: d.updatedAt as Date,
    productStatus: normalizeProductStatus(d.productStatus),
  };
}

function normalizeProductStatus(raw: unknown): MonitorProductStatus {
  const value = String(raw ?? '').trim();
  return (MONITOR_PRODUCT_STATUSES as readonly string[]).includes(value)
    ? (value as MonitorProductStatus)
    : 'watching';
}

function isoOrNull(raw: unknown): string | null {
  if (!raw) return null;
  if (raw instanceof Date) return raw.toISOString();
  const d = new Date(String(raw));
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}
