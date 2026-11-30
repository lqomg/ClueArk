import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import type { ActionType } from '@ant-design/pro-components';
import { ProTable } from '@ant-design/pro-components';
import { Card, Checkbox, Col, Descriptions, Drawer, Row, Button, Statistic, Tag, Typography, message, Popconfirm, Space } from 'antd';
import { getJob, getJobStats, listJobs, replayJobPush } from '@/features/jobs/api';
import { buildJobColumns } from '@/features/jobs/job-type-columns';
import {
  jobStatusLabel,
  jobTypeLabel,
  sourceKindLabel,
} from '@/shared/constants/job-labels';
import {
  jobTypeCategory,
  jobTypeCategoryLabel,
  jobTypeCategoryTagColor,
} from '@/shared/constants/job-categories';
import { formatDateTime, formatJsonDisplay } from '@/shared/utils';
import {
  extractLlmCalls,
  formatLlmCallsSummary,
  isLlmJobType,
} from '@/shared/utils/llm-job-meta';
import type { AdminJobDetail, AdminJobRow } from '@/shared/types';
import { ApiError } from '@/shared/api/http';
import { useTranslation } from 'react-i18next';

export function JobsPage() {
  const { t } = useTranslation();
  const actionRef = useRef<ActionType>();
  const [searchParams, setSearchParams] = useSearchParams();
  const presetMonitorId = searchParams.get('monitorId') ?? undefined;
  const presetSourceId = searchParams.get('sourceId') ?? undefined;
  const presetFeedItemId = searchParams.get('feedItemId') ?? undefined;
  const presetUnfinished = searchParams.get('unfinished') === '1' || searchParams.get('unfinished') === 'true';
  const [unfinishedOnly, setUnfinishedOnly] = useState(presetUnfinished);
  const [selectedType, setSelectedType] = useState<string | undefined>();
  const [stats, setStats] = useState<{ completed: number; failed: number; active: number }>({
    completed: 0,
    failed: 0,
    active: 0,
  });
  const [detailOpen, setDetailOpen] = useState(false);
  const [detail, setDetail] = useState<AdminJobDetail | null>(null);
  const [replayingPush, setReplayingPush] = useState(false);

  const handleReplayPush = useCallback(async (jobId: string) => {
    setReplayingPush(true);
    try {
      const res = await replayJobPush(jobId);
      if (res.skipped) {
        message.warning(t('jobs.page.pushAlready', { jobId: res.jobId }));
      } else {
        message.success(t('jobs.page.pushEnqueued', { jobId: res.jobId }));
      }
      refreshStats();
      actionRef.current?.reload();
      setDetail((prev) => {
        if (prev?.id === jobId) {
          void getJob(jobId).then(setDetail);
        }
        return prev;
      });
    } catch (e) {
      message.error(e instanceof ApiError ? e.message : t('jobs.page.opFailed'));
    } finally {
      setReplayingPush(false);
    }
  }, [t]);

  const handleOpenDetail = useCallback(async (id: string) => {
    try {
      const job = await getJob(id);
      setDetail(job);
      setDetailOpen(true);
    } catch (e) {
      message.error(e instanceof ApiError ? e.message : t('jobs.page.loadFailed'));
    }
  }, [t]);

  const canReplayPush = (row: AdminJobRow) => row.type === 'send_push';

  const refreshStats = () => {
    getJobStats(24).then((res) => {
      let completed = 0;
      let failed = 0;
      let active = 0;
      for (const b of res.buckets) {
        const c = b.count;
        if (b._id.status === 'completed') completed += c;
        else if (b._id.status === 'failed') failed += c;
        else if (b._id.status === 'active' || b._id.status === 'queued') active += c;
      }
      setStats({ completed, failed, active });
    });
  };

  useEffect(() => {
    refreshStats();
  }, []);

  const dash = '—';

  const columns = useMemo(
    () =>
      buildJobColumns({
        selectedType,
        unfinishedOnly,
        presetMonitorId,
        presetSourceId,
        presetFeedItemId,
        onOpenDetail: (id) => {
          void handleOpenDetail(id);
        },
        onReplayPush: (id) => {
          void handleReplayPush(id);
        },
      }),
    [
      selectedType,
      unfinishedOnly,
      presetMonitorId,
      presetSourceId,
      presetFeedItemId,
      handleOpenDetail,
      handleReplayPush,
      t,
    ],
  );

  const syncUnfinishedToUrl = (checked: boolean) => {
    setUnfinishedOnly(checked);
    const next = new URLSearchParams(searchParams);
    if (checked) next.set('unfinished', '1');
    else next.delete('unfinished');
    setSearchParams(next, { replace: true });
    actionRef.current?.reload();
  };

  return (
    <>
      <Row gutter={16} style={{ marginBottom: 16 }}>
        <Col span={8}>
          <Card>
            <Statistic title={t('jobs.page.completed24h')} value={stats.completed} />
          </Card>
        </Col>
        <Col span={8}>
          <Card>
            <Statistic title={t('jobs.page.failed24h')} value={stats.failed} valueStyle={{ color: '#cf1322' }} />
          </Card>
        </Col>
        <Col span={8}>
          <Card>
            <Statistic title={t('jobs.page.active24h')} value={stats.active} />
          </Card>
        </Col>
      </Row>

      <ProTable<AdminJobRow>
        headerTitle={t('jobs.page.headerTitle')}
        actionRef={actionRef}
        rowKey="id"
        columns={columns}
        search={{ labelWidth: 'auto' }}
        params={{ monitorId: presetMonitorId, sourceId: presetSourceId, feedItemId: presetFeedItemId, unfinishedOnly }}
        toolBarRender={() => [
          <Checkbox
            key="unfinished"
            checked={unfinishedOnly}
            onChange={(e) => syncUnfinishedToUrl(e.target.checked)}
          >
            {t('jobs.page.onlyOpen')}
          </Checkbox>,
        ]}
        request={async (params) => {
          const sourceId =
            (params.sourceId as string | undefined)?.trim() || presetSourceId;
          const monitorId =
            (params.monitorId as string | undefined)?.trim() || presetMonitorId;
          const feedItemId =
            (params.feedItemId as string | undefined)?.trim() || presetFeedItemId;
          const nextType =
            typeof params.type === 'string' && params.type.trim()
              ? params.type.trim()
              : undefined;
          setSelectedType(nextType);
          const useUnfinished = unfinishedOnly;
          const res = await listJobs({
            page: params.current ?? 1,
            pageSize: params.pageSize ?? 30,
            type: nextType,
            status: useUnfinished ? undefined : (params.status as string | undefined),
            monitorId,
            sourceId,
            feedItemId,
            unfinished: useUnfinished || undefined,
            orderBy: useUnfinished ? 'queue' : 'recent',
          });
          return { data: res.items, total: res.total, success: true };
        }}
        pagination={{ defaultPageSize: 30 }}
      />

      <Drawer
        title={t('jobs.page.detailTitle')}
        width={720}
        open={detailOpen}
        onClose={() => setDetailOpen(false)}
        extra={
          detail && canReplayPush(detail) ? (
            <Popconfirm title={t('jobs.page.replayConfirm')} onConfirm={() => void handleReplayPush(detail.id)}>
              <Button type="primary" loading={replayingPush}>
                {t('jobs.page.replay')}
              </Button>
            </Popconfirm>
          ) : null
        }
      >
        {detail ? (
          <>
            <Descriptions column={1} bordered size="small" style={{ marginBottom: 16 }}>
              <Descriptions.Item label={'ID'}>{detail.id}</Descriptions.Item>
              <Descriptions.Item label={t('jobs.page.type')}>
                {(() => {
                  const category = jobTypeCategory(detail.type);
                  return (
                    <Space size={4} wrap>
                      {category ? (
                        <Tag color={jobTypeCategoryTagColor(category)}>{jobTypeCategoryLabel(category)}</Tag>
                      ) : null}
                      <span>{jobTypeLabel(detail.type)}</span>
                      <Typography.Text type="secondary">{detail.type}</Typography.Text>
                    </Space>
                  );
                })()}
              </Descriptions.Item>
              <Descriptions.Item label={t('jobs.page.status')}>{jobStatusLabel(detail.status)}</Descriptions.Item>
              <Descriptions.Item label={t('jobs.page.queue')}>{detail.queue ?? dash}</Descriptions.Item>
              <Descriptions.Item label={t('jobs.page.trigger')}>{detail.trigger ?? dash}</Descriptions.Item>
              <Descriptions.Item label={t('jobs.page.source')}>
                {detail.sourceId ? (
                  <>
                    {detail.sourceName ?? detail.sourceId}
                    {detail.sourceKind ? `（${sourceKindLabel(detail.sourceKind)}）` : ''}
                    <Typography.Text type="secondary" copyable={{ text: detail.sourceId }} style={{ display: 'block' }}>
                      {detail.sourceId}
                    </Typography.Text>
                  </>
                ) : (
                  dash
                )}
              </Descriptions.Item>
              <Descriptions.Item label={t('jobs.page.monitor')}>
                {detail.monitorId ? (
                  <>
                    {detail.monitorTitle ?? detail.monitorId}
                    <Typography.Text type="secondary" copyable={{ text: detail.monitorId }} style={{ display: 'block' }}>
                      {detail.monitorId}
                    </Typography.Text>
                  </>
                ) : (
                  dash
                )}
              </Descriptions.Item>
              {isLlmJobType(detail.type) ? (
                <Descriptions.Item label={t('jobs.page.llmProvider')}>
                  {extractLlmCalls(detail.resultSummary).length ? (
                    <Typography.Paragraph style={{ margin: 0, whiteSpace: 'pre-wrap' }}>
                      {formatLlmCallsSummary(extractLlmCalls(detail.resultSummary), true)}
                      {extractLlmCalls(detail.resultSummary).map((call) => (
                        <div key={call.callLogId}>
                          <Link to={`/llm-call-logs?id=${call.callLogId}`}>{t('jobs.page.viewLlmLog')}</Link>
                          <Typography.Text type="secondary" style={{ marginLeft: 8 }}>
                            ({call.callLogId})
                          </Typography.Text>
                        </div>
                      ))}
                    </Typography.Paragraph>
                  ) : (
                    t('jobs.page.noLlmCall')
                  )}
                </Descriptions.Item>
              ) : null}
              <Descriptions.Item label={t('jobs.page.feedItemId')}>
                {detail.feedItemId ? (
                  <Typography.Text copyable>{detail.feedItemId}</Typography.Text>
                ) : (
                  dash
                )}
              </Descriptions.Item>
              <Descriptions.Item label={t('jobs.page.error')}>
                {detail.errorMessage ? (
                  <Typography.Paragraph style={{ margin: 0, whiteSpace: 'pre-wrap' }}>
                    {detail.errorMessage}
                  </Typography.Paragraph>
                ) : (
                  dash
                )}
              </Descriptions.Item>
              <Descriptions.Item label={t('jobs.page.resultSummary')}>
                {detail.resultSummary == null ? (
                  dash
                ) : (
                  <pre style={{ margin: 0, whiteSpace: 'pre-wrap', wordBreak: 'break-all' }}>
                    {formatJsonDisplay(detail.resultSummary)}
                  </pre>
                )}
              </Descriptions.Item>
              <Descriptions.Item label={t('jobs.page.startedAt')}>{formatDateTime(detail.startedAt)}</Descriptions.Item>
              <Descriptions.Item label={t('jobs.page.queuedAt')}>{formatDateTime(detail.queuedAt)}</Descriptions.Item>
              <Descriptions.Item label={t('jobs.page.completedAt')}>{formatDateTime(detail.completedAt)}</Descriptions.Item>
            </Descriptions>
            <Card title={'Payload'} size="small">
              <pre style={{ margin: 0, whiteSpace: 'pre-wrap', wordBreak: 'break-all' }}>
                {JSON.stringify(detail.payload ?? {}, null, 2)}
              </pre>
            </Card>
          </>
        ) : null}
      </Drawer>
    </>
  );
}
