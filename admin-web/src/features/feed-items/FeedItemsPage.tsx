import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import type { ActionType, ProColumns } from '@ant-design/pro-components';
import { ProTable } from '@ant-design/pro-components';
import { Alert, Button, Descriptions, Drawer, Tag, Typography, message } from 'antd';
import dayjs from 'dayjs';
import { getFeedItem, listFeedItems } from '@/features/feed-items/api';
import { ReindexEmbeddingsModal } from '@/features/feed-items/ReindexEmbeddingsModal';
import { getSource, listAllSources } from '@/features/sources/api';
import { formatDateTime } from '@/shared/utils';
import type { AdminFeedItemDetail, AdminFeedItemRow, AdminSource } from '@/shared/types';
import { ApiError } from '@/shared/api/http';
import { useTranslation } from 'react-i18next';
import i18n from '@/i18n';

const PIPELINE_STATUS_COLORS: Record<string, string> = {
  pending: 'default',
  embedded: 'processing',
  matched: 'success',
  failed: 'error',
};

/** pipelineStatus omitted by default on ingest; “not embedded” filter includes null, missing field, or literal pending */
function pipelineStatusValueEnum() {
  return {
    pending: { text: i18n.t('feedItems.page.statusPending') },
    embedded: { text: i18n.t('feedItems.page.statusEmbedded') },
    matched: { text: i18n.t('feedItems.page.statusMatched') },
    failed: { text: i18n.t('feedItems.page.statusFailed') },
  };
}

function pipelineStatusLabel(status: string | null | undefined): string {
  if (!status) return i18n.t('feedItems.page.statusPending');
  const map = pipelineStatusValueEnum();
  return map[status as keyof typeof map]?.text ?? status;
}


function toIsoQueryParam(value: unknown): string | undefined {
  if (value == null || value === '') return undefined;
  const parsed = dayjs(value as string | number | Date);
  return parsed.isValid() ? parsed.toISOString() : undefined;
}

export function FeedItemsPage() {
  const { t } = useTranslation();
  const actionRef = useRef<ActionType>();
  const [searchParams, setSearchParams] = useSearchParams();
  const presetSourceId = searchParams.get('sourceId') ?? undefined;
  const [sources, setSources] = useState<AdminSource[]>([]);
  const [presetSource, setPresetSource] = useState<AdminSource | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const [detail, setDetail] = useState<AdminFeedItemDetail | null>(null);
  const [reindexOpen, setReindexOpen] = useState(false);

  useEffect(() => {
    listAllSources(true)
      .then(setSources)
      .catch(() => message.error(t('feedItems.page.loadFailed')));
  }, []);

  useEffect(() => {
    if (!presetSourceId) {
      setPresetSource(null);
      return;
    }
    getSource(presetSourceId)
      .then(setPresetSource)
      .catch(() => setPresetSource(null));
  }, [presetSourceId]);

  const sourceOptions = useMemo(
    () =>
      sources.map((s) => ({
        label: s.displayName,
        value: s.id,
      })),
    [sources],
  );

  const tableParams = useMemo(
    () => (presetSourceId ? { sourceId: presetSourceId } : {}),
    [presetSourceId],
  );

  const dash = '—';

  const columns: ProColumns<AdminFeedItemRow>[] = useMemo(
    () => [
      {
        title: t('feedItems.page.colTitle'),
        dataIndex: 'title',
        ellipsis: true,
        width: 280,
        render: (_, row) => (
          <Typography.Link href={row.link} target="_blank" rel="noopener noreferrer" ellipsis>
            {row.title}
          </Typography.Link>
        ),
      },
      {
        title: t('feedItems.page.colSource'),
        dataIndex: 'sourceId',
        width: 180,
        valueType: 'select',
        fieldProps: {
          showSearch: true,
          optionFilterProp: 'label',
          options: sourceOptions,
          allowClear: true,
        },
        render: (_, row) =>
          row.sourceId ? (
            <Link to={`/feed-items?sourceId=${row.sourceId}`}>{row.sourceDisplayName || row.sourceId}</Link>
          ) : (
            dash
          ),
      },
      {
        title: t('feedItems.page.colPipeline'),
        dataIndex: 'pipelineStatus',
        width: 120,
        valueType: 'select',
        valueEnum: pipelineStatusValueEnum(),
        render: (_, row) => {
          const status = row.pipelineStatus;
          const label = pipelineStatusLabel(status);
          return (
            <Tag color={PIPELINE_STATUS_COLORS[status ?? 'pending'] ?? 'default'}>{label}</Tag>
          );
        },
      },
      {
        title: t('feedItems.page.colPublishedAt'),
        dataIndex: 'publishedAt',
        width: 170,
        valueType: 'dateTimeRange',
        search: {
          transform: (value) => ({
            publishedFrom: value?.[0],
            publishedTo: value?.[1],
          }),
        },
        render: (_, row) => formatDateTime(row.publishedAt),
      },
      {
        title: t('feedItems.page.colSearch'),
        dataIndex: 'search',
        hideInTable: true,
      },
      {
        title: t('feedItems.page.colActions'),
        valueType: 'option',
        width: 90,
        search: false,
        render: (_, row) => [
          <Button
            key="detail"
            type="link"
            size="small"
            onClick={async () => {
              try {
                const d = await getFeedItem(row.id);
                setDetail(d);
                setDetailOpen(true);
              } catch (e) {
                message.error(e instanceof ApiError ? e.message : t('feedItems.page.loadFailed'));
              }
            }}
          >
            {t('feedItems.page.detail')}
          </Button>,
        ],
      },
    ],
    [dash, sourceOptions, t],
  );

  function clearSourceFilter() {
    const next = new URLSearchParams(searchParams);
    next.delete('sourceId');
    setSearchParams(next, { replace: true });
    actionRef.current?.reload();
  }

  return (
    <>
      {presetSourceId ? (
        <Alert
          type="info"
          showIcon
          style={{ marginBottom: 16 }}
          message={t('feedItems.page.currentSource', { name: presetSource?.displayName ?? presetSourceId })}
          action={
            <Button size="small" onClick={clearSourceFilter}>
              {t('feedItems.page.viewAllSources')}
            </Button>
          }
        />
      ) : null}

      <ProTable<AdminFeedItemRow>
        key={presetSourceId ?? 'all'}
        headerTitle={t('feedItems.page.headerTitle')}
        actionRef={actionRef}
        rowKey="id"
        columns={columns}
        search={{ labelWidth: 'auto' }}
        params={tableParams}
        toolBarRender={() => [
          <Button key="reindex" type="primary" onClick={() => setReindexOpen(true)}>
            {t('feedItems.page.reindex')}
          </Button>,
        ]}
        form={{
          initialValues: presetSourceId ? { sourceId: presetSourceId } : undefined,
        }}
        request={async (params) => {
          const res = await listFeedItems({
            page: params.current ?? 1,
            pageSize: params.pageSize ?? 20,
            sourceId: typeof params.sourceId === 'string' && params.sourceId ? params.sourceId : undefined,
            pipelineStatus: typeof params.pipelineStatus === 'string' ? params.pipelineStatus : undefined,
            search: typeof params.search === 'string' && params.search.trim() ? params.search.trim() : undefined,
            publishedFrom: toIsoQueryParam(params.publishedFrom),
            publishedTo: toIsoQueryParam(params.publishedTo),
          });
          return { data: res.items, total: res.total, success: true };
        }}
        pagination={{ defaultPageSize: 20, showSizeChanger: true }}
      />

      <ReindexEmbeddingsModal open={reindexOpen} onClose={() => setReindexOpen(false)} />

      <Drawer title={t('feedItems.page.drawerTitle')} width={720} open={detailOpen} onClose={() => setDetailOpen(false)}>
        {detail ? (
          <Descriptions column={1} bordered size="small">
            <Descriptions.Item label={'ID'}>{detail.id}</Descriptions.Item>
            <Descriptions.Item label={t('feedItems.page.colTitle')}>
              <Typography.Link href={detail.link} target="_blank" rel="noopener noreferrer">
                {detail.title}
              </Typography.Link>
            </Descriptions.Item>
            <Descriptions.Item label={t('feedItems.page.colSource')}>
              {detail.sourceId ? (
                <>
                  <Link to={`/feed-items?sourceId=${detail.sourceId}`}>
                    {detail.sourceDisplayName || detail.sourceId}
                  </Link>
                  <Typography.Text type="secondary" copyable={{ text: detail.sourceId }} style={{ display: 'block' }}>
                    {detail.sourceId}
                  </Typography.Text>
                </>
              ) : (
                dash
              )}
            </Descriptions.Item>
            <Descriptions.Item label={t('feedItems.page.summary')}>
              <Typography.Paragraph style={{ margin: 0, whiteSpace: 'pre-wrap' }}>
                {detail.summary || dash}
              </Typography.Paragraph>
            </Descriptions.Item>
            <Descriptions.Item label={t('feedItems.page.colPublishedAt')}>
              {formatDateTime(detail.publishedAt)}
            </Descriptions.Item>
            <Descriptions.Item label={t('feedItems.page.colPipeline')}>
              <Tag color={PIPELINE_STATUS_COLORS[detail.pipelineStatus ?? 'pending'] ?? 'default'}>
                {pipelineStatusLabel(detail.pipelineStatus)}
              </Tag>
            </Descriptions.Item>
            <Descriptions.Item label={t('feedItems.page.embeddedAt')}>
              {detail.embeddedAt ? formatDateTime(detail.embeddedAt) : dash}
            </Descriptions.Item>
            <Descriptions.Item label={t('feedItems.page.clusterId')}>
              {detail.clusterId ?? dash}
            </Descriptions.Item>
            <Descriptions.Item label={t('feedItems.page.itemKey')}>
              <Typography.Text copyable>{detail.itemKey}</Typography.Text>
            </Descriptions.Item>
            <Descriptions.Item label={'GUID'}>
              {detail.guid ? <Typography.Text copyable>{detail.guid}</Typography.Text> : dash}
            </Descriptions.Item>
            <Descriptions.Item label={t('feedItems.page.colCreatedAt')}>
              {formatDateTime(detail.createdAt)}
            </Descriptions.Item>
            <Descriptions.Item label={t('feedItems.page.colUpdatedAt')}>
              {formatDateTime(detail.updatedAt)}
            </Descriptions.Item>
          </Descriptions>
        ) : null}
      </Drawer>
    </>
  );
}
