import { Link } from 'react-router-dom';
import { Card, Descriptions, Empty, Space, Statistic, Table, Tag, Typography } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { formatDateTime } from '@/shared/utils';
import type {
  AdminMonitorDetail,
  AdminMonitorJobDiagnostic,
  AdminMonitorLlmDiagnostic,
  AdminMonitorOpsOverview,
  AdminMonitorPipelineCounts,
  AdminMonitorSourceDiagnostic,
} from '@/shared/types';
import { useTranslation } from 'react-i18next';
import i18n from '@/i18n';

const dash = '-';

const healthColor: Record<AdminMonitorOpsOverview['diagnostics']['health']['level'], string> = {
  ok: 'green',
  warning: 'orange',
  critical: 'red',
};

function healthLabel(level: AdminMonitorOpsOverview['diagnostics']['health']['level']): string {
  return i18n.t(`monitors.diagnostics.health.${level}`);
}

const jobStatusColor: Record<string, string> = {
  pending: 'default',
  queued: 'blue',
  active: 'processing',
  completed: 'green',
  failed: 'red',
  cancelled: 'default',
};

const llmStatusColor: Record<string, string> = {
  succeeded: 'green',
  failed: 'red',
  json_invalid: 'orange',
  validation_failed: 'orange',
};

export function MonitorDiagnosticsPanel({
  monitor,
  ops,
}: {
  monitor: AdminMonitorDetail;
  ops: AdminMonitorOpsOverview | null;
}) {
  const { t } = useTranslation();
  const diagnostics = ops?.diagnostics;
  if (!diagnostics) return <Empty description={t('monitors.diagnostics.noData')} />;
  const feedItemsPath =
    monitor.sourceIds.length === 1
      ? `/feed-items?sourceId=${monitor.sourceIds[0]}`
      : '/feed-items';

  return (
    <Space direction="vertical" size={16} style={{ width: '100%' }}>
      <Card
        title={t('monitors.diagnostics.healthTitle')}
        extra={
          <Space wrap>
            <Tag color={healthColor[diagnostics.health.level]}>
              {healthLabel(diagnostics.health.level)}
            </Tag>
            <Typography.Text type="secondary">
              {formatDateTime(diagnostics.generatedAt)}
            </Typography.Text>
          </Space>
        }
      >
        <Space direction="vertical" size={12} style={{ width: '100%' }}>
          <Space wrap size={24}>
            <Statistic title={t('monitors.diagnostics.boundSources')} value={diagnostics.sources.total} />
            <Statistic title={t('monitors.diagnostics.enabledSources')} value={diagnostics.sources.enabled} />
            <Statistic title={t('monitors.diagnostics.items24h')} value={diagnostics.pipeline.feedItems24h.total} />
            <Statistic title={t('monitors.diagnostics.alerts24h')} value={diagnostics.pipeline.alerts24h} />
            <Statistic title={t('monitors.diagnostics.notifications24h')} value={diagnostics.pipeline.notifications24h} />
          </Space>
          <Descriptions column={1} size="small" bordered>
            <Descriptions.Item label={t('monitors.diagnostics.reasons')}>
              {diagnostics.health.reasons.length
                ? diagnostics.health.reasons.map((reason) => (
                    <Tag key={reason} color={diagnostics.health.level === 'critical' ? 'red' : 'orange'}>
                      {reason}
                    </Tag>
                  ))
                : t('monitors.diagnostics.noIssues')}
            </Descriptions.Item>
            <Descriptions.Item label={t('monitors.diagnostics.windowLabel')}>
              {t('monitors.diagnostics.windowText', { hours: diagnostics.windowHours, since: formatDateTime(diagnostics.since) })}
            </Descriptions.Item>
            <Descriptions.Item label={t('monitors.diagnostics.links')}>
              <Space wrap>
                <Link to={feedItemsPath}>{t('monitors.diagnostics.linkItems')}</Link>
                <Link to={`/jobs?monitorId=${monitor.id}`}>{t('monitors.diagnostics.linkJobs')}</Link>
                <Link to={`/llm-call-logs?monitorId=${monitor.id}`}>{t('monitors.diagnostics.linkLlm')}</Link>
              </Space>
            </Descriptions.Item>
          </Descriptions>
        </Space>
      </Card>

      <Card title={t('monitors.diagnostics.pipelineStats')}>
        <Table
          rowKey="window"
          dataSource={[
            {
              window: '24h',
              feedItems: diagnostics.pipeline.feedItems24h,
              alerts: diagnostics.pipeline.alerts24h,
              notifications: diagnostics.pipeline.notifications24h,
            },
            {
              window: '7d',
              feedItems: diagnostics.pipeline.feedItems168h,
              alerts: diagnostics.pipeline.alerts168h,
              notifications: diagnostics.pipeline.notifications168h,
            },
          ]}
          pagination={false}
          size="small"
          columns={[
            { title: t('monitors.diagnostics.colWindow'), dataIndex: 'window', width: 80 },
            {
              title: t('monitors.diagnostics.colTotal'),
              dataIndex: 'feedItems',
              width: 110,
              render: (counts: AdminMonitorPipelineCounts) => counts.total,
            },
            {
              title: t('monitors.diagnostics.colEmbedded'),
              dataIndex: 'feedItems',
              width: 110,
              render: (counts: AdminMonitorPipelineCounts) => counts.embedded,
            },
            {
              title: t('monitors.diagnostics.colMatched'),
              dataIndex: 'feedItems',
              width: 110,
              render: (counts: AdminMonitorPipelineCounts) => counts.matched,
            },
            {
              title: t('monitors.diagnostics.colFailed'),
              dataIndex: 'feedItems',
              width: 90,
              render: (counts: AdminMonitorPipelineCounts) =>
                counts.failed ? <Tag color="red">{counts.failed}</Tag> : counts.failed,
            },
            {
              title: t('monitors.diagnostics.colPending'),
              dataIndex: 'feedItems',
              width: 110,
              render: (counts: AdminMonitorPipelineCounts) => counts.pending,
            },
            { title: t('monitors.diagnostics.colAlerts'), dataIndex: 'alerts', width: 100 },
            { title: t('monitors.diagnostics.colNotifications'), dataIndex: 'notifications', width: 100 },
          ]}
        />
      </Card>

      <Card title={t('monitors.diagnostics.sourceHealth')}>
        <Table
          rowKey="id"
          dataSource={diagnostics.sources.items}
          pagination={false}
          size="small"
          columns={buildSourceColumns()}
        />
      </Card>

      <Card
        title={t('monitors.diagnostics.recentJobs')}
        extra={
          <Space wrap>
            <Tag>{t('monitors.diagnostics.jobsTotal24h', { count: diagnostics.jobs.total24h })}</Tag>
            <Tag color={diagnostics.jobs.failed24h ? 'red' : 'green'}>
              {t('monitors.diagnostics.jobsFailed24h', { count: diagnostics.jobs.failed24h })}
            </Tag>
            <Tag>{t('monitors.diagnostics.jobsActive', { count: diagnostics.jobs.activeOrQueued })}</Tag>
          </Space>
        }
      >
        <Table
          rowKey="id"
          dataSource={diagnostics.jobs.items}
          pagination={false}
          size="small"
          columns={buildJobColumns()}
        />
      </Card>

      <Card
        title={t('monitors.diagnostics.llmCalls')}
        extra={
          <Space wrap>
            <Tag>{t('monitors.diagnostics.llmTotal24h', { count: diagnostics.llm.total24h })}</Tag>
            <Tag color={diagnostics.llm.failed24h ? 'red' : 'green'}>
              {t('monitors.diagnostics.llmFailed24h', { count: diagnostics.llm.failed24h })}
            </Tag>
          </Space>
        }
      >
        <Table
          rowKey="id"
          dataSource={diagnostics.llm.items}
          pagination={false}
          size="small"
          columns={buildLlmColumns()}
        />
      </Card>
    </Space>
  );
}

const buildSourceColumns = (): ColumnsType<AdminMonitorSourceDiagnostic> => [
  {
    title: i18n.t('monitors.diagnostics.colSource'),
    dataIndex: 'displayName',
    render: (_, item) => (
      <Space direction="vertical" size={0}>
        <Typography.Text strong>{item.displayName || dash}</Typography.Text>
        <Typography.Text type="secondary">{item.kind || dash}</Typography.Text>
      </Space>
    ),
  },
  {
    title: i18n.t('monitors.diagnostics.colStatus'),
    dataIndex: 'enabled',
    width: 170,
    render: (_, item) => (
      <Space wrap>
        <Tag color={item.enabled ? 'green' : 'error'}>
          {item.enabled ? i18n.t('monitors.diagnostics.available') : i18n.t('monitors.diagnostics.hardDisabled')}
        </Tag>
        {item.stale ? <Tag color="orange">{i18n.t('monitors.diagnostics.stale')}</Tag> : null}
        {item.hasRecentError ? <Tag color="red">{i18n.t('monitors.diagnostics.fetchError')}</Tag> : null}
      </Space>
    ),
  },
  {
    title: i18n.t('monitors.diagnostics.lastSuccess'),
    dataIndex: 'lastSuccessAt',
    width: 170,
    render: (value) => formatDateTime(value),
  },
  {
    title: i18n.t('monitors.diagnostics.lastPolled'),
    dataIndex: 'lastPolledAt',
    width: 170,
    render: (value) => formatDateTime(value),
  },
  {
    title: i18n.t('monitors.diagnostics.nextPoll'),
    dataIndex: 'nextPollAt',
    width: 170,
    render: (value) => formatDateTime(value),
  },
  {
    title: i18n.t('monitors.diagnostics.lastError'),
    dataIndex: 'lastError',
    ellipsis: true,
    render: (value, item) => (item.lastErrorAt ? value || dash : dash),
  },
];

const buildJobColumns = (): ColumnsType<AdminMonitorJobDiagnostic> => [
  {
    title: i18n.t('monitors.diagnostics.colTime'),
    dataIndex: 'createdAt',
    width: 170,
    render: (value) => formatDateTime(value),
  },
  {
    title: i18n.t('monitors.diagnostics.colType'),
    dataIndex: 'type',
    width: 150,
    render: (value) => <Tag>{value || dash}</Tag>,
  },
  {
    title: i18n.t('monitors.diagnostics.colStatus'),
    dataIndex: 'status',
    width: 110,
    render: (value) => <Tag color={jobStatusColor[String(value)]}>{value || dash}</Tag>,
  },
  {
    title: i18n.t('monitors.diagnostics.colAttempts'),
    dataIndex: 'attempts',
    width: 90,
    render: (_, item) => `${item.attempts}/${item.maxAttempts}`,
  },
  {
    title: i18n.t('monitors.diagnostics.colDuration'),
    dataIndex: 'durationMs',
    width: 100,
    render: (value) => (typeof value === 'number' ? `${value}ms` : dash),
  },
  {
    title: i18n.t('monitors.diagnostics.colError'),
    dataIndex: 'errorMessage',
    ellipsis: true,
    render: (value) => value || dash,
  },
];

const buildLlmColumns = (): ColumnsType<AdminMonitorLlmDiagnostic> => [
  {
    title: i18n.t('monitors.diagnostics.colTime'),
    dataIndex: 'createdAt',
    width: 170,
    render: (value) => formatDateTime(value),
  },
  {
    title: i18n.t('monitors.diagnostics.colTask'),
    dataIndex: 'task',
    width: 170,
    render: (value) => <Tag>{value || dash}</Tag>,
  },
  {
    title: i18n.t('monitors.diagnostics.colStatus'),
    dataIndex: 'status',
    width: 130,
    render: (value) => <Tag color={llmStatusColor[String(value)]}>{value || dash}</Tag>,
  },
  {
    title: i18n.t('monitors.diagnostics.colModel'),
    dataIndex: 'model',
    width: 190,
    render: (_, item) => `${item.providerSlug || dash} / ${item.model || dash}`,
  },
  {
    title: i18n.t('monitors.diagnostics.colDuration'),
    dataIndex: 'latencyMs',
    width: 100,
    render: (value) => `${Number(value ?? 0)}ms`,
  },
  {
    title: i18n.t('monitors.diagnostics.colError'),
    dataIndex: 'errorMessage',
    ellipsis: true,
    render: (value) => value || dash,
  },
];
