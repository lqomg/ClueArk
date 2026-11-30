import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  Button,
  Card,
  Descriptions,
  Empty,
  Popconfirm,
  Space,
  Spin,
  Statistic,
  Table,
  Tabs,
  Tag,
  Typography,
  message,
} from 'antd';
import {
  deleteMonitor,
  getMonitor,
  getMonitorOpsOverview,
  listMonitorGateDecisions,
  type AdminGateDecisionItem,
} from '@/features/monitors/api';
import { MonitorDiagnosticsPanel } from '@/features/monitors/MonitorDiagnosticsPanel';
import { MonitorDevelopmentConsolidatePanel } from '@/features/monitors/MonitorDevelopmentConsolidatePanel';
import { MonitorSourcesEditor } from '@/features/monitors/MonitorSourcesEditor';
import { MonitorTuningPanel } from '@/features/monitors/MonitorTuningPanel';
import { formatDateTime } from '@/shared/utils';
import {
  resolveSourceCoverageStatus,
  sourceCoverageColor,
  sourceCoverageLabel,
} from '@/shared/utils/sourceCoverage';
import { relevanceToPercent } from '@/shared/utils/relevanceScore';
import type { AdminMonitorDetail, AdminMonitorOpsOverview } from '@/shared/types';
import {
  alertReasonCodeLabel,
  gateReasonCodeLabel,
} from '@/shared/constants/monitor-labels';
import { ApiError } from '@/shared/api/http';
import { useTranslation } from 'react-i18next';

const dash = '-';

export function MonitorDetailPage() {
  const { t } = useTranslation();
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const [row, setRow] = useState<AdminMonitorDetail | null>(null);
  const [ops, setOps] = useState<AdminMonitorOpsOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setLoadFailed(false);
    setOps(null);
    getMonitor(id)
      .then((monitor) => {
        if (!alive) return;
        setRow(monitor);
        void getMonitorOpsOverview(id)
          .then((overview) => {
            if (alive) setOps(overview);
          })
          .catch((e) => {
            if (!alive) return;
            message.error(e instanceof ApiError ? e.message : t('monitors.detail.loadOpsFailed'));
          });
      })
      .catch((e) => {
        if (!alive) return;
        setRow(null);
        setLoadFailed(true);
        message.error(e instanceof ApiError ? e.message : t('monitors.detail.loadFailed'));
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [id]);

  if (loading) {
    return <Spin style={{ display: 'block', margin: '80px auto' }} />;
  }
  if (!row) {
    return <Card>{loadFailed ? t('monitors.detail.loadMonitorFailed') : t('monitors.detail.notFound')}</Card>;
  }

  const coverageStatus = resolveSourceCoverageStatus(row.sourceCoverageStatus, row.sourceCount);

  return (
    <>
      <Card
        title={row.title || t('monitors.detail.title')}
        extra={
          <Space wrap>
            <Link to={`/jobs?monitorId=${row.id}`}>{t('monitors.detail.relatedJobs')}</Link>
            <Link to={`/llm-call-logs?monitorId=${row.id}`}>{t('monitors.detail.llmLogs')}</Link>
            <Popconfirm
              title={t('monitors.detail.confirmDelete')}
              onConfirm={async () => {
                try {
                  await deleteMonitor(row.id);
                  message.success(t('monitors.detail.deleted'));
                  navigate('/monitors', { replace: true });
                } catch (e) {
                  message.error(e instanceof ApiError ? e.message : t('monitors.detail.deleteFailed'));
                }
              }}
            >
              <Button danger>{t('monitors.detail.delete')}</Button>
            </Popconfirm>
          </Space>
        }
      >
        <Descriptions column={1} bordered size="small">
          <Descriptions.Item label="ID">{row.id}</Descriptions.Item>
          <Descriptions.Item label={t('monitors.detail.owner')}>
            {row.owner.email} ({row.owner.username})
          </Descriptions.Item>
          <Descriptions.Item label={t('monitors.detail.topic')}>{row.topicPrompt || dash}</Descriptions.Item>
          <Descriptions.Item label={t('monitors.detail.focus')}>
            {row.topicScope?.focus?.length ? row.topicScope.focus.join('、') : dash}
          </Descriptions.Item>
          <Descriptions.Item label={t('monitors.detail.exclude')}>
            {row.topicScope?.exclude?.length ? row.topicScope.exclude.join('、') : dash}
          </Descriptions.Item>
          <Descriptions.Item label={t('monitors.detail.scopeNotes')}>
            {row.topicScope?.notes?.trim() ? row.topicScope.notes : dash}
          </Descriptions.Item>
          <Descriptions.Item label={t('monitors.detail.description')}>{row.description || dash}</Descriptions.Item>
          <Descriptions.Item label={t('monitors.detail.createStatus')}>
            <Tag>{row.createStatus}</Tag>
          </Descriptions.Item>
          {row.baselineStatus ? (
            <Descriptions.Item label={t('monitors.detail.baselineStatus')}>
              <Tag>{row.baselineStatus}</Tag>
            </Descriptions.Item>
          ) : null}
          <Descriptions.Item label={t('monitors.detail.minCosine')}>
            {row.minCosine} ({relevanceToPercent(row.minCosine)})
          </Descriptions.Item>
          <Descriptions.Item label={t('monitors.detail.primarySources')}>
            {row.sourceBindings.filter((binding) => binding.role === 'primary_subject_feed').length}
          </Descriptions.Item>
          <Descriptions.Item label={t('monitors.detail.sourceCount')}>{row.sourceCount}</Descriptions.Item>
          <Descriptions.Item label={t('monitors.detail.sourceCoverage')}>
            <Tag color={sourceCoverageColor[coverageStatus]}>
              {sourceCoverageLabel(coverageStatus)}
            </Tag>
          </Descriptions.Item>
          <Descriptions.Item label={t('monitors.detail.keywords')}>{row.keywords.join('、') || dash}</Descriptions.Item>
          <Descriptions.Item label={t('monitors.detail.entities')}>{row.entities.join('、') || dash}</Descriptions.Item>
          <Descriptions.Item label={t('monitors.detail.createdAt')}>{formatDateTime(row.createdAt)}</Descriptions.Item>
          <Descriptions.Item label={t('monitors.detail.updatedAt')}>{formatDateTime(row.updatedAt)}</Descriptions.Item>
        </Descriptions>
      </Card>

      <Tabs
        style={{ marginTop: 16 }}
        items={[
          {
            key: 'diagnostics',
            label: t('monitors.detail.tabDiagnostics'),
            children: <MonitorDiagnosticsPanel monitor={row} ops={ops} />,
          },
          {
            key: 'user-view',
            label: t('monitors.detail.tabUserView'),
            children: <MonitorUserView monitor={row} ops={ops} />,
          },
          {
            key: 'alerts',
            label: t('monitors.detail.tabAlerts'),
            children: <MonitorAlertsTable ops={ops} />,
          },
          {
            key: 'gate-decisions',
            label: t('monitors.detail.tabGate'),
            children: <MonitorGateDecisionsTable monitorId={row.id} />,
          },
          {
            key: 'consolidate',
            label: t('monitors.detail.tabConsolidate'),
            children: <MonitorDevelopmentConsolidatePanel monitorId={row.id} />,
          },
          {
            key: 'notifications',
            label: t('monitors.detail.tabNotifications'),
            children: <MonitorNotificationsTable ops={ops} />,
          },
          {
            key: 'tuning',
            label: t('monitors.detail.tabTuning'),
            children: <MonitorTuningPanel monitor={row} />,
          },
          {
            key: 'sources',
            label: t('monitors.detail.tabSources'),
            children: <MonitorSourcesEditor monitor={row} onSaved={setRow} />,
          },
        ]}
      />
    </>
  );
}

function tagList(values: string[]) {
  if (!values.length) return dash;
  return values.map((value) => <Tag key={value}>{value}</Tag>);
}

function MonitorUserView({
  monitor,
  ops,
}: {
  monitor: AdminMonitorDetail;
  ops: AdminMonitorOpsOverview | null;
}) {
  const { t } = useTranslation();
  if (!ops) return <Empty description={t('monitors.detail.noOps')} />;
  const intel = ops.intelligence;
  return (
    <Space direction="vertical" size={16} style={{ width: '100%' }}>
      <Card>
        <Space wrap size={24}>
          <Statistic title={t('monitors.detail.metricStatus')} value={intel.status} />
          <Statistic title={t('monitors.detail.heat')} value={intel.heatIndex ?? dash} />
          <Statistic title={t('monitors.detail.new24h')} value={intel.metrics.newLast24h} />
          <Statistic title={t('monitors.detail.windowItems')} value={intel.metrics.totalInWindow} />
          <Statistic title={t('monitors.detail.boundSources')} value={intel.metrics.boundSourceCount} />
        </Space>
      </Card>
      <Card title={t('monitors.detail.userSideStatus')}>
        <Descriptions column={1} size="small" bordered>
          <Descriptions.Item label={t('monitors.detail.colTitle')}>{monitor.title || dash}</Descriptions.Item>
          <Descriptions.Item label={t('monitors.detail.description')}>{monitor.description || dash}</Descriptions.Item>
          <Descriptions.Item label={t('monitors.detail.lastActivity')}>
            {formatDateTime(intel.metrics.lastActivityAt)}
          </Descriptions.Item>
          <Descriptions.Item label={t('monitors.detail.metricsComputedAt')}>
            {formatDateTime(intel.computedAt)}
          </Descriptions.Item>
          <Descriptions.Item label={t('monitors.detail.keywords')}>{tagList(monitor.keywords)}</Descriptions.Item>
          <Descriptions.Item label={t('monitors.detail.entities')}>{tagList(monitor.entities)}</Descriptions.Item>
          <Descriptions.Item label={t('monitors.detail.chartKeywords')}>
            {intel.chartKeywords.length
              ? intel.chartKeywords.map((item) => (
                  <Tag key={item.name}>
                    {item.name} · {item.count}
                  </Tag>
                ))
              : dash}
          </Descriptions.Item>
          <Descriptions.Item label={t('monitors.detail.trend')}>
            {intel.trend.length
              ? intel.trend.map((item) => (
                  <Tag key={item.date}>
                    {item.date}: {item.count}
                  </Tag>
                ))
              : dash}
          </Descriptions.Item>
        </Descriptions>
      </Card>
    </Space>
  );
}

function MonitorGateDecisionsTable({ monitorId }: { monitorId: string }) {
  const { t } = useTranslation();
  const [loading, setLoading] = useState(false);
  const [rows, setRows] = useState<AdminGateDecisionItem[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [action, setAction] = useState<'wake' | 'drop' | undefined>();

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    void listMonitorGateDecisions(monitorId, {
      page,
      pageSize: 20,
      recentHours: 24 * 7,
      action,
    })
      .then((res) => {
        if (cancelled) return;
        setRows(res.items);
        setTotal(res.total);
      })
      .catch((e) => {
        if (!cancelled) message.error(e instanceof Error ? e.message : t('monitors.detail.loadGateFailed'));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [monitorId, page, action]);

  return (
    <Card
      title={t('monitors.detail.gateTitle', { total })}
      extra={
        <Space>
          {[
            { key: undefined, label: t('monitors.detail.filterAll') },
            { key: 'wake' as const, label: t('monitors.detail.wake') },
            { key: 'drop' as const, label: t('monitors.detail.drop') },
          ].map((f) => (
            <Button
              key={String(f.key ?? 'all')}
              size="small"
              type={action === f.key ? 'primary' : 'default'}
              onClick={() => {
                setAction(f.key);
                setPage(1);
              }}
            >
              {f.label}
            </Button>
          ))}
        </Space>
      }
    >
      <Table
        rowKey="id"
        loading={loading}
        dataSource={rows}
        size="small"
        pagination={{
          current: page,
          pageSize: 20,
          total,
          onChange: (p) => setPage(p),
        }}
        expandable={{
          expandedRowRender: (item) => (
            <Space direction="vertical" size={4} className="w-full text-xs">
              {item.stages.map((s, i) => {
                const reasonLabel = gateReasonCodeLabel(s.reasonCode, s.reasonText);
                return (
                  <div key={`${s.stage}-${i}`}>
                    <Tag>{s.stage}</Tag>
                    <span>
                      {s.action}
                      {reasonLabel && reasonLabel !== '—' ? ` — ${reasonLabel}` : ''}
                    </span>
                    {typeof s.score === 'number' ? (
                      <Typography.Text type="secondary"> score={s.score.toFixed(3)}</Typography.Text>
                    ) : null}
                  </div>
                );
              })}
              {item.llm ? (
                <Typography.Text type="secondary">
                  LLM {item.llm.failed ? t('monitors.detail.llmFailed') : ''}
                  {item.llm.reason}
                  {item.llm.promptHash ? ` · #${item.llm.promptHash}` : ''}
                  {item.llm.callLogId ? (
                    <>
                      {' · '}
                      <Link to={`/llm-call-logs?id=${encodeURIComponent(item.llm.callLogId)}`}>
                        {t('monitors.detail.callLog')}
                      </Link>
                    </>
                  ) : null}
                </Typography.Text>
              ) : null}
            </Space>
          ),
        }}
        columns={[
          {
            title: t('monitors.detail.colTime'),
            dataIndex: 'createdAt',
            width: 170,
            render: (value) => formatDateTime(value),
          },
          {
            title: t('monitors.detail.colAction'),
            dataIndex: 'finalAction',
            width: 80,
            render: (v: string) => (
              <Tag color={v === 'wake' ? 'green' : 'default'}>
                {v === 'wake' ? t('monitors.detail.wake') : t('monitors.detail.drop')}
              </Tag>
            ),
          },
          {
            title: t('monitors.detail.colTitleReason'),
            render: (_, item) => (
              <Space direction="vertical" size={2}>
                <Typography.Text>{item.itemTitle || dash}</Typography.Text>
                <Typography.Text type="secondary">{item.summaryReason}</Typography.Text>
              </Space>
            ),
          },
          {
            title: t('monitors.detail.colSource'),
            dataIndex: 'sourceDisplayName',
            width: 140,
            render: (v) => v || dash,
          },
        ]}
        locale={{ emptyText: <Empty description={t('monitors.detail.noDecisions')} /> }}
      />
    </Card>
  );
}

function MonitorAlertsTable({ ops }: { ops: AdminMonitorOpsOverview | null }) {
  const { t } = useTranslation();
  const rows = ops?.alerts.items ?? [];
  return (
    <Card title={t('monitors.detail.alertsTitle', { total: ops?.alerts.total ?? 0 })}>
      <Table
        rowKey="id"
        dataSource={rows}
        pagination={false}
        size="small"
        columns={[
          {
            title: t('monitors.detail.colTime'),
            dataIndex: 'publishedAt',
            width: 170,
            render: (value) => formatDateTime(value),
          },
          {
            title: t('monitors.detail.colQuote'),
            dataIndex: 'quote',
            render: (_, item) => (
              <Space direction="vertical" size={2}>
                <Typography.Text>{item.quote || dash}</Typography.Text>
                {item.translatedQuote && item.translatedQuote !== item.quote ? (
                  <Typography.Text type="secondary">{item.translatedQuote}</Typography.Text>
                ) : null}
              </Space>
            ),
          },
          {
            title: t('monitors.detail.colReason'),
            dataIndex: 'reasonCode',
            width: 130,
            render: (value) => <Tag>{alertReasonCodeLabel(String(value ?? ''))}</Tag>,
          },
          {
            title: t('monitors.detail.colSource'),
            dataIndex: 'sourceDisplayName',
            width: 180,
            render: (_, item) => {
              const parts = [item.sourceDisplayName, item.authorScreenName]
                .map((value) => String(value ?? '').trim())
                .filter(Boolean);
              return parts.length ? parts.join(' · ') : dash;
            },
          },
          {
            title: t('monitors.detail.tabNotifications'),
            dataIndex: 'notified',
            width: 110,
            render: (value, item) =>
              value ? <Tag color="green">{t('monitors.detail.notified')}</Tag> : <Tag>{item.suppressReason || t('monitors.detail.notNotified')}</Tag>,
          },
        ]}
      />
    </Card>
  );
}

function MonitorNotificationsTable({ ops }: { ops: AdminMonitorOpsOverview | null }) {
  const { t } = useTranslation();
  const rows = ops?.notifications.items ?? [];
  return (
    <Card
      title={t('monitors.detail.notificationsTitle', { total: ops?.notifications.total ?? 0, unread: ops?.notifications.unread ?? 0 })}
    >
      <Table
        rowKey="id"
        dataSource={rows}
        pagination={false}
        size="small"
        columns={[
          {
            title: t('monitors.detail.colTime'),
            dataIndex: 'createdAt',
            width: 170,
            render: (value) => formatDateTime(value),
          },
          {
            title: t('monitors.detail.colNotificationBody'),
            dataIndex: 'title',
            render: (_, item) => (
              <Space direction="vertical" size={2}>
                <Typography.Text strong>{item.title || dash}</Typography.Text>
                <Typography.Text type="secondary">{item.body || dash}</Typography.Text>
              </Space>
            ),
          },
          {
            title: t('monitors.detail.colAlertId'),
            dataIndex: 'alertId',
            width: 220,
            render: (value) => value || dash,
          },
          {
            title: t('monitors.detail.colRead'),
            dataIndex: 'readAt',
            width: 100,
            render: (value) => (value ? <Tag color="green">{t('monitors.detail.colRead')}</Tag> : <Tag>{t('monitors.detail.unread')}</Tag>),
          },
        ]}
      />
    </Card>
  );
}
