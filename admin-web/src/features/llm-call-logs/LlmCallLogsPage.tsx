import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import type { ActionType, ProColumns } from '@ant-design/pro-components';
import { ProTable } from '@ant-design/pro-components';
import { Descriptions, Drawer, Tag, Typography } from 'antd';
import { getLlmCallLog, listLlmCallLogs } from '@/features/llm-call-logs/api';
import {
  llmCallContextLabel,
  llmCallContextValueEnum,
  llmCallStatusColor,
  llmCallStatusLabel,
  llmCallStatusValueEnum,
  llmCallTaskLabel,
  llmCallTaskValueEnum,
} from '@/shared/constants/llm-call-log-labels';
import { formatDateTime } from '@/shared/utils';
import type { AdminLlmCallLogDetail, AdminLlmCallLogRow } from '@/shared/types';
import { useTranslation } from 'react-i18next';

export function LlmCallLogsPage() {
  const { t } = useTranslation();
  const actionRef = useRef<ActionType>();
  const [searchParams] = useSearchParams();
  const presetId = searchParams.get('id') ?? undefined;
  const presetJobId = searchParams.get('jobId') ?? undefined;
  const presetFeedItemId = searchParams.get('feedItemId') ?? undefined;
  const presetMonitorId = searchParams.get('monitorId') ?? undefined;
  const [detailOpen, setDetailOpen] = useState(false);
  const [detail, setDetail] = useState<AdminLlmCallLogDetail | null>(null);
  const dash = '—';

  useEffect(() => {
    if (!presetId) return;
    void getLlmCallLog(presetId).then((d) => {
      setDetail(d);
      setDetailOpen(true);
    });
  }, [presetId]);

  const columns: ProColumns<AdminLlmCallLogRow>[] = useMemo(
    () => [
      {
        title: t('llmCallLogs.page.colTask'),
        dataIndex: 'task',
        width: 180,
        valueType: 'select',
        valueEnum: llmCallTaskValueEnum(),
        render: (_, row) => llmCallTaskLabel(row.task),
      },
      {
        title: t('llmCallLogs.page.colStatus'),
        dataIndex: 'status',
        width: 120,
        valueType: 'select',
        valueEnum: llmCallStatusValueEnum(),
        render: (_, row) => (
          <Tag color={llmCallStatusColor[row.status] ?? 'default'}>{llmCallStatusLabel(row.status)}</Tag>
        ),
      },
      {
        title: t('llmCallLogs.page.colContext'),
        dataIndex: 'invocationContext',
        width: 120,
        valueType: 'select',
        valueEnum: llmCallContextValueEnum(),
        render: (_, row) => llmCallContextLabel(row.invocationContext),
      },
      {
        title: t('llmCallLogs.page.colProvider'),
        dataIndex: 'providerSlug',
        width: 160,
        ellipsis: true,
        render: (_, row) => row.providerLabel?.trim() || row.providerSlug,
      },
      {
        title: t('llmCallLogs.page.colModel'),
        dataIndex: 'model',
        width: 160,
        ellipsis: true,
      },
      {
        title: t('llmCallLogs.page.colLatency'),
        dataIndex: 'latencyMs',
        width: 100,
        search: false,
      },
      {
        title: t('llmCallLogs.page.colJobId'),
        dataIndex: 'jobId',
        width: 120,
        ellipsis: true,
        copyable: true,
        hideInTable: true,
        initialValue: presetJobId,
      },
      {
        title: t('llmCallLogs.page.colItemId'),
        dataIndex: 'feedItemId',
        width: 120,
        ellipsis: true,
        copyable: true,
        hideInTable: true,
        initialValue: presetFeedItemId,
      },
      {
        title: t('llmCallLogs.page.colMonitorId'),
        dataIndex: 'monitorId',
        width: 120,
        ellipsis: true,
        copyable: true,
        hideInTable: true,
        initialValue: presetMonitorId,
      },
      {
        title: t('llmCallLogs.page.colError'),
        dataIndex: 'errorMessage',
        ellipsis: true,
        search: false,
        render: (_, row) =>
          row.errorMessage ? (
            <Typography.Text type="danger" ellipsis style={{ maxWidth: 220 }}>
              {row.errorMessage}
            </Typography.Text>
          ) : (
            dash
          ),
      },
      {
        title: t('llmCallLogs.page.colCreatedAt'),
        dataIndex: 'createdAt',
        width: 170,
        search: false,
        render: (_, row) => formatDateTime(row.createdAt),
      },
      {
        title: t('llmCallLogs.page.colActions'),
        valueType: 'option',
        width: 80,
        render: (_, row) => [
          <a
            key="detail"
            onClick={async () => {
              const d = await getLlmCallLog(row.id);
              setDetail(d);
              setDetailOpen(true);
            }}
          >
            {t('llmCallLogs.page.detail')}
          </a>,
        ],
      },
    ],
    [dash, presetJobId, presetFeedItemId, presetMonitorId, t],
  );

  return (
    <>
      <ProTable<AdminLlmCallLogRow>
        headerTitle={t('llmCallLogs.page.headerTitle')}
        actionRef={actionRef}
        rowKey="id"
        columns={columns}
        search={{ labelWidth: 'auto' }}
        params={{ jobId: presetJobId, feedItemId: presetFeedItemId, monitorId: presetMonitorId }}
        request={async (params) => {
          const res = await listLlmCallLogs({
            page: params.current ?? 1,
            pageSize: params.pageSize ?? 30,
            task: params.task as string | undefined,
            status: params.status as string | undefined,
            invocationContext: params.invocationContext as string | undefined,
            providerSlug: params.providerSlug as string | undefined,
            jobId: (params.jobId as string | undefined) || presetJobId,
            feedItemId: (params.feedItemId as string | undefined) || presetFeedItemId,
            monitorId: (params.monitorId as string | undefined) || presetMonitorId,
          });
          return { data: res.items, total: res.total, success: true };
        }}
        pagination={{ defaultPageSize: 30 }}
      />

      <Drawer title={t('llmCallLogs.page.drawerTitle')} width={800} open={detailOpen} onClose={() => setDetailOpen(false)}>
        {detail ? (
          <>
            <Descriptions column={1} bordered size="small" style={{ marginBottom: 16 }}>
              <Descriptions.Item label={'ID'}>
                <Typography.Text copyable>{detail.id}</Typography.Text>
              </Descriptions.Item>
              <Descriptions.Item label={t('llmCallLogs.page.colTask')}>
                {llmCallTaskLabel(detail.task)}
                <Typography.Text type="secondary" style={{ marginLeft: 8 }}>
                  {detail.task}
                </Typography.Text>
              </Descriptions.Item>
              <Descriptions.Item label={t('llmCallLogs.page.colStatus')}>
                <Tag color={llmCallStatusColor[detail.status] ?? 'default'}>
                  {llmCallStatusLabel(detail.status)}
                </Tag>
              </Descriptions.Item>
              <Descriptions.Item label={t('llmCallLogs.page.colContext')}>
                {llmCallContextLabel(detail.invocationContext)}
              </Descriptions.Item>
              <Descriptions.Item label={t('llmCallLogs.page.colProvider')}>
                {detail.providerLabel ?? detail.providerSlug} · {detail.model}
              </Descriptions.Item>
              <Descriptions.Item label={t('llmCallLogs.page.colLatency')}>{detail.latencyMs}</Descriptions.Item>
              <Descriptions.Item label={t('llmCallLogs.page.callIndex')}>{detail.callIndex}</Descriptions.Item>
              <Descriptions.Item label={t('llmCallLogs.page.colJobId')}>
                {detail.jobId ? <Typography.Text copyable>{detail.jobId}</Typography.Text> : dash}
              </Descriptions.Item>
              <Descriptions.Item label={t('llmCallLogs.page.colItemId')}>
                {detail.feedItemId ? <Typography.Text copyable>{detail.feedItemId}</Typography.Text> : dash}
              </Descriptions.Item>
              <Descriptions.Item label={t('llmCallLogs.page.colMonitorId')}>
                {detail.monitorId ? <Typography.Text copyable>{detail.monitorId}</Typography.Text> : dash}
              </Descriptions.Item>
              <Descriptions.Item label={t('llmCallLogs.page.colUserId')}>
                {detail.userId ? <Typography.Text copyable>{detail.userId}</Typography.Text> : dash}
              </Descriptions.Item>
              <Descriptions.Item label={t('llmCallLogs.page.colError')}>
                {detail.errorMessage ? (
                  <Typography.Paragraph style={{ margin: 0, whiteSpace: 'pre-wrap' }}>
                    {detail.errorMessage}
                  </Typography.Paragraph>
                ) : (
                  dash
                )}
              </Descriptions.Item>
              <Descriptions.Item label={t('llmCallLogs.page.systemChars')}>
                {detail.requestSystemChars}
              </Descriptions.Item>
              <Descriptions.Item label={t('llmCallLogs.page.userChars')}>{detail.requestUserChars}</Descriptions.Item>
              <Descriptions.Item label={t('llmCallLogs.page.responseChars')}>{detail.rawResponseChars}</Descriptions.Item>
              <Descriptions.Item label={t('llmCallLogs.page.colCreatedAt')}>
                {formatDateTime(detail.createdAt)}
              </Descriptions.Item>
            </Descriptions>
            <Typography.Title level={5}>{t('llmCallLogs.page.systemPrompt')}</Typography.Title>
            <pre style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word', maxHeight: 240, overflow: 'auto' }}>
              {detail.requestSystemPreview || dash}
            </pre>
            <Typography.Title level={5} style={{ marginTop: 16 }}>
              {t('llmCallLogs.page.userPrompt')}
            </Typography.Title>
            <pre style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word', maxHeight: 240, overflow: 'auto' }}>
              {detail.requestUserPreview || dash}
            </pre>
            <Typography.Title level={5} style={{ marginTop: 16 }}>
              {t('llmCallLogs.page.rawResponse')}
            </Typography.Title>
            <pre style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word', maxHeight: 360, overflow: 'auto' }}>
              {detail.rawResponsePreview || dash}
            </pre>
          </>
        ) : null}
      </Drawer>
    </>
  );
}
