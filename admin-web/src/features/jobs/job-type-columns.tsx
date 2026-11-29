import type { ProColumns } from '@ant-design/pro-components';
import { Popconfirm, Space, Tag, Tooltip, Typography } from 'antd';
import {
  jobStatusLabel,
  jobStatusValueEnum,
  jobTypeHint,
  jobTypeLabel,
  sourceKindLabel,
} from '@/shared/constants/job-labels';
import {
  jobTypeCategory,
  jobTypeCategoryLabel,
  jobTypeCategoryTagColor,
  jobTypeGroupedSelectOptions,
} from '@/shared/constants/job-categories';
import { formatDateTime } from '@/shared/utils';
import {
  extractLlmCalls,
  formatLlmCallsSummary,
  isLlmJobType,
} from '@/shared/utils/llm-job-meta';
import type { AdminJobRow } from '@/shared/types';
import {
  formatJsonPreview,
  formatNotificationMode,
  formatPushResult,
  formatReindexBatch,
  formatReindexWindow,
  formatRematch,
  formatUpserted,
  previewStr,
} from '@/features/jobs/job-result-summary';
import i18n from '@/i18n';

export type JobColumnsContext = {
  selectedType?: string;
  unfinishedOnly: boolean;
  presetMonitorId?: string;
  presetSourceId?: string;
  presetFeedItemId?: string;
  onOpenDetail: (id: string) => void;
  onReplayPush: (id: string) => void;
};

const DASH = '—';

const statusColor: Record<string, string> = {
  completed: 'success',
  failed: 'error',
  active: 'processing',
  queued: 'warning',
  pending: 'default',
  cancelled: 'default',
};

function LlmProviderCell({
  type,
  resultSummary,
}: {
  type: string;
  resultSummary: AdminJobRow['resultSummary'];
}) {
  if (!isLlmJobType(type)) return <span>{DASH}</span>;
  const calls = extractLlmCalls(resultSummary);
  if (!calls.length) {
    return (
      <Typography.Text type="secondary" style={{ fontSize: 12 }}>
        {i18n.t('jobs.columns.noLlm')}
      </Typography.Text>
    );
  }
  const text = formatLlmCallsSummary(calls);
  return (
    <Tooltip title={text}>
      <Typography.Text ellipsis style={{ maxWidth: 220 }}>
        {text}
      </Typography.Text>
    </Tooltip>
  );
}

function RelationCell({
  label,
  id,
}: {
  label: string | null | undefined;
  id: string | null | undefined;
}) {
  if (!id) return <span>{DASH}</span>;
  const text = label?.trim() || id;
  return (
    <Tooltip title={`ID: ${id}`}>
      <Typography.Text ellipsis style={{ maxWidth: 220 }}>
        {text}
      </Typography.Text>
    </Tooltip>
  );
}

function EllipsisText({ text, maxWidth = 180 }: { text: string; maxWidth?: number }) {
  return (
    <Tooltip title={text}>
      <Typography.Text ellipsis style={{ maxWidth }}>
        {text}
      </Typography.Text>
    </Tooltip>
  );
}

function typeColumn(): ProColumns<AdminJobRow> {
  return {
    title: i18n.t('jobs.columns.type'),
    dataIndex: 'type',
    width: 260,
    valueType: 'select',
    fieldProps: {
      options: jobTypeGroupedSelectOptions(),
      allowClear: true,
    },
    render: (_, row) => {
      const category = jobTypeCategory(row.type);
      return (
        <Tooltip title={`${jobTypeHint(row.type)}（${row.type}）`}>
          <Space size={4} wrap>
            {category ? (
              <Tag color={jobTypeCategoryTagColor(category)} style={{ margin: 0 }}>
                {jobTypeCategoryLabel(category)}
              </Tag>
            ) : null}
            <span>{jobTypeLabel(row.type)}</span>
          </Space>
        </Tooltip>
      );
    },
  };
}

function statusColumn(ctx: JobColumnsContext): ProColumns<AdminJobRow> {
  return {
    title: i18n.t('jobs.columns.status'),
    dataIndex: 'status',
    width: 100,
    valueType: 'select',
    valueEnum: jobStatusValueEnum(),
    fieldProps: { disabled: ctx.unfinishedOnly },
    render: (_, row) => (
      <Tooltip title={row.status}>
        <Tag color={statusColor[row.status] ?? 'default'}>{jobStatusLabel(row.status)}</Tag>
      </Tooltip>
    ),
  };
}

function llmColumn(): ProColumns<AdminJobRow> {
  return {
    title: i18n.t('jobs.columns.llmProvider'),
    dataIndex: 'resultSummary',
    width: 220,
    search: false,
    ellipsis: true,
    render: (_, row) => <LlmProviderCell type={row.type} resultSummary={row.resultSummary} />,
  };
}

function monitorColumn(
  ctx: JobColumnsContext,
  opts: { hideInTable?: boolean } = {},
): ProColumns<AdminJobRow> {
  return {
    title: i18n.t('jobs.columns.monitor'),
    dataIndex: 'monitorId',
    width: 180,
    ellipsis: true,
    hideInTable: opts.hideInTable,
    initialValue: ctx.presetMonitorId,
    render: (_, row) => <RelationCell label={row.monitorTitle} id={row.monitorId} />,
  };
}

function sourceColumn(
  ctx: JobColumnsContext,
  opts: { hideInTable?: boolean } = {},
): ProColumns<AdminJobRow> {
  return {
    title: i18n.t('jobs.columns.source'),
    dataIndex: 'sourceId',
    width: 200,
    ellipsis: true,
    copyable: true,
    hideInTable: opts.hideInTable,
    initialValue: ctx.presetSourceId,
    render: (_, row) => {
      if (!row.sourceId) return DASH;
      const kind = sourceKindLabel(row.sourceKind);
      const name = row.sourceName?.trim();
      const label = name ? (kind ? `${name}（${kind}）` : name) : row.sourceId;
      return <RelationCell label={label} id={row.sourceId} />;
    },
  };
}

function feedItemColumn(
  ctx: JobColumnsContext,
  opts: { hideInTable?: boolean } = {},
): ProColumns<AdminJobRow> {
  return {
    title: i18n.t('jobs.columns.feedItemId'),
    dataIndex: 'feedItemId',
    width: 140,
    ellipsis: true,
    copyable: true,
    hideInTable: opts.hideInTable ?? true,
    initialValue: ctx.presetFeedItemId,
  };
}

function queuedAtColumn(ctx: JobColumnsContext): ProColumns<AdminJobRow> {
  return {
    title: i18n.t('jobs.columns.queuedAt'),
    dataIndex: 'queuedAt',
    search: false,
    width: 180,
    hideInTable: !ctx.unfinishedOnly,
    render: (_, row) => formatDateTime(row.queuedAt),
  };
}

function createdAtColumn(): ProColumns<AdminJobRow> {
  return {
    title: i18n.t('jobs.columns.createdAt'),
    dataIndex: 'createdAt',
    search: false,
    width: 180,
    render: (_, row) => formatDateTime(row.createdAt),
  };
}

function durationColumn(): ProColumns<AdminJobRow> {
  return {
    title: i18n.t('jobs.columns.duration'),
    dataIndex: 'durationMs',
    search: false,
    width: 100,
  };
}

function actionsColumn(ctx: JobColumnsContext): ProColumns<AdminJobRow> {
  return {
    title: i18n.t('jobs.columns.actions'),
    valueType: 'option',
    width: 140,
    render: (_, row) => [
      <a key="detail" onClick={() => ctx.onOpenDetail(row.id)}>
        {i18n.t('jobs.columns.detail')}
      </a>,
      row.type === 'send_push' ? (
        <Popconfirm
          key="replay"
          title={i18n.t('jobs.columns.replayConfirm')}
          onConfirm={() => ctx.onReplayPush(row.id)}
        >
          <a>{i18n.t('jobs.columns.replay')}</a>
        </Popconfirm>
      ) : null,
    ],
  };
}

function idPreviewColumn(title: string, key: string, width = 160): ProColumns<AdminJobRow> {
  return {
    title,
    search: false,
    width,
    ellipsis: true,
    render: (_, row) => {
      const v = previewStr(row.payloadPreview, key);
      if (!v) return DASH;
      return (
        <Tooltip title={v}>
          <Typography.Text ellipsis style={{ maxWidth: width }} copyable={{ text: v }}>
            {v}
          </Typography.Text>
        </Tooltip>
      );
    },
  };
}

function summaryLineColumn(
  title: string,
  format: (summary: AdminJobRow['resultSummary']) => string,
  width = 220,
): ProColumns<AdminJobRow> {
  return {
    title,
    search: false,
    width,
    ellipsis: true,
    render: (_, row) => {
      const text = format(row.resultSummary);
      if (text === DASH) return DASH;
      return <EllipsisText text={text} maxWidth={width} />;
    },
  };
}

type VisibleFlags = {
  monitor?: boolean;
  source?: boolean;
  feedItem?: boolean;
  llm?: boolean;
};

function typedExtraColumns(type: string): {
  columns: ProColumns<AdminJobRow>[];
  visible: VisibleFlags;
} {
  switch (type) {
    case 'send_push':
      return {
        visible: {},
        columns: [
          idPreviewColumn(i18n.t('jobs.columns.user'), 'userId'),
          idPreviewColumn(i18n.t('jobs.columns.notification'), 'notificationId'),
          summaryLineColumn(i18n.t('jobs.columns.result'), formatPushResult),
        ],
      };
    case 'source_poll':
      return {
        visible: { source: true },
        columns: [
          {
            title: i18n.t('jobs.columns.upserted'),
            search: false,
            width: 90,
            render: (_, row) => formatUpserted(row.resultSummary),
          },
          {
            title: 'URL',
            search: false,
            width: 180,
            ellipsis: true,
            render: (_, row) => {
              const url =
                previewStr(row.payloadPreview, 'url') ??
                previewStr(row.payloadPreview, 'feedUrl');
              if (!url) return DASH;
              return <EllipsisText text={url} />;
            },
          },
        ],
      };
    case 'crawl_social':
      return {
        visible: { source: true },
        columns: [
          {
            title: i18n.t('jobs.columns.account'),
            search: false,
            width: 160,
            ellipsis: true,
            render: (_, row) => {
              const p = previewStr(row.payloadPreview, 'platform');
              const sn = previewStr(row.payloadPreview, 'screenName');
              if (!p && !sn) return DASH;
              return <EllipsisText text={[p, sn].filter(Boolean).join(' · ')} maxWidth={160} />;
            },
          },
          {
            title: i18n.t('jobs.columns.upserted'),
            search: false,
            width: 90,
            render: (_, row) => formatUpserted(row.resultSummary),
          },
        ],
      };
    case 'process_new_item':
      return {
        visible: { source: true, feedItem: true },
        columns: [
          {
            title: i18n.t('jobs.columns.notificationMode'),
            search: false,
            width: 110,
            render: (_, row) => formatNotificationMode(row.payloadPreview),
          },
        ],
      };
    case 'item_ready':
      return {
        visible: { source: true, feedItem: true },
        columns: [
          idPreviewColumn('clusterId', 'clusterId', 140),
          {
            title: i18n.t('jobs.columns.notificationMode'),
            search: false,
            width: 110,
            render: (_, row) => formatNotificationMode(row.payloadPreview),
          },
        ],
      };
    case 'reindex_monitor':
      return {
        visible: { monitor: true },
        columns: [summaryLineColumn(i18n.t('jobs.columns.summary'), formatRematch)],
      };
    case 'reindex_feed_embeddings':
      return {
        visible: {},
        columns: [
          {
            title: i18n.t('jobs.columns.timeWindow'),
            search: false,
            width: 220,
            ellipsis: true,
            render: (_, row) => {
              const text = formatReindexWindow(row.payloadPreview);
              if (text === DASH) return DASH;
              return <EllipsisText text={text} maxWidth={220} />;
            },
          },
          summaryLineColumn(i18n.t('jobs.columns.batch'), formatReindexBatch),
        ],
      };
    case 'localize_developments':
      return {
        visible: { monitor: true, llm: true },
        columns: [
          {
            title: i18n.t('jobs.columns.language'),
            search: false,
            width: 100,
            render: (_, row) => previewStr(row.payloadPreview, 'locale') ?? DASH,
          },
        ],
      };
    case 'extract_evidence_image':
      return {
        visible: { feedItem: true },
        columns: [summaryLineColumn(i18n.t('jobs.columns.resultSummary'), (s) => formatJsonPreview(s))],
      };
    case 'send_email':
      return {
        visible: { user: true },
        columns: [summaryLineColumn(i18n.t('jobs.columns.resultSummary'), (s) => formatJsonPreview(s))],
      };
    case 'monitor_coverage_repair':
      return {
        visible: { monitor: true },
        columns: [summaryLineColumn(i18n.t('jobs.columns.resultSummary'), (s) => formatJsonPreview(s))],
      };
    default:
      return {
        visible: {},
        columns: [summaryLineColumn(i18n.t('jobs.columns.resultSummary'), (s) => formatJsonPreview(s))],
      };
  }
}

/**
 * Build ProTable columns. When `selectedType` is set, show type-specific columns;
 * otherwise keep the generic mixed-type layout.
 */
export function buildJobColumns(ctx: JobColumnsContext): ProColumns<AdminJobRow>[] {
  const head = [typeColumn(), statusColumn(ctx)];
  const tail = [queuedAtColumn(ctx), createdAtColumn(), durationColumn(), actionsColumn(ctx)];

  if (!ctx.selectedType) {
    return [
      ...head,
      llmColumn(),
      monitorColumn(ctx),
      sourceColumn(ctx),
      feedItemColumn(ctx, { hideInTable: true }),
      ...tail,
    ];
  }

  const { columns: extras, visible } = typedExtraColumns(ctx.selectedType);
  const mid: ProColumns<AdminJobRow>[] = [];

  if (visible.monitor) mid.push(monitorColumn(ctx));
  else mid.push(monitorColumn(ctx, { hideInTable: true }));

  if (visible.source) mid.push(sourceColumn(ctx));
  else mid.push(sourceColumn(ctx, { hideInTable: true }));

  if (visible.feedItem) mid.push(feedItemColumn(ctx, { hideInTable: false }));
  else mid.push(feedItemColumn(ctx, { hideInTable: true }));

  if (visible.llm) mid.push(llmColumn());

  mid.push(...extras);

  return [...head, ...mid, ...tail];
}
