import { useState } from 'react';
import {
  Alert,
  Button,
  Card,
  Checkbox,
  Popconfirm,
  Space,
  Table,
  Tag,
  Typography,
  message,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import {
  applyMonitorDevelopmentConsolidations,
  previewMonitorDevelopmentConsolidations,
  type AdminDevelopmentConsolidationEdge,
  type AdminDevelopmentConsolidationPreview,
} from '@/features/monitors/api';
import { ApiError } from '@/shared/api/http';
import { useTranslation } from 'react-i18next';

const reasonColor: Record<AdminDevelopmentConsolidationEdge['reason'], string> = {
  cluster: 'blue',
  near_dup: 'purple',
  llm: 'orange',
};

function formatScore(score: number | null | undefined): string {
  if (typeof score !== 'number' || !Number.isFinite(score)) return '-';
  return score.toFixed(4);
}

export function MonitorDevelopmentConsolidatePanel({ monitorId }: { monitorId: string }) {
  const { t } = useTranslation();
  const [grayZone, setGrayZone] = useState(false);
  const [preview, setPreview] = useState<
    (AdminDevelopmentConsolidationPreview & { merged?: number }) | null
  >(null);
  const [loading, setLoading] = useState(false);
  const [applying, setApplying] = useState(false);

  const loadPreview = async (nextGrayZone = grayZone) => {
    setLoading(true);
    try {
      const data = await previewMonitorDevelopmentConsolidations(monitorId, nextGrayZone);
      setPreview(data);
      if (!data.edges.length) {
        message.info(
          nextGrayZone
            ? t('monitors.consolidate.noEdgesGray')
            : t('monitors.consolidate.noEdges'),
        );
      }
    } catch (e) {
      message.error(e instanceof ApiError ? e.message : t('monitors.consolidate.previewFailed'));
    } finally {
      setLoading(false);
    }
  };

  const edgeColumns: ColumnsType<AdminDevelopmentConsolidationEdge> = [
    {
      title: t('monitors.consolidate.colReason'),
      dataIndex: 'reason',
      width: 110,
      render: (value: AdminDevelopmentConsolidationEdge['reason']) => (
        <Tag color={reasonColor[value]}>{t(`monitors.consolidate.reason.${value}`)}</Tag>
      ),
    },
    {
      title: t('monitors.consolidate.colKeep'),
      dataIndex: 'keeperTitle',
      render: (value, row) => (
        <Space direction="vertical" size={0}>
          <Typography.Text>{value || row.keeperId}</Typography.Text>
          <Typography.Text type="secondary" copyable>
            {row.keeperId}
          </Typography.Text>
        </Space>
      ),
    },
    {
      title: t('monitors.consolidate.colAbsorb'),
      dataIndex: 'loserTitle',
      render: (value, row) => (
        <Space direction="vertical" size={0}>
          <Typography.Text>{value || row.loserId}</Typography.Text>
          <Typography.Text type="secondary" copyable>
            {row.loserId}
          </Typography.Text>
        </Space>
      ),
    },
    {
      title: t('monitors.consolidate.colCosine'),
      dataIndex: 'score',
      width: 90,
      render: (value) => formatScore(value),
    },
  ];

  return (
    <Space direction="vertical" size={16} style={{ width: '100%' }}>
      <Card
        title={t('monitors.consolidate.title')}
        extra={
          <Space wrap>
            <Checkbox
              checked={grayZone}
              onChange={(e) => {
                setGrayZone(e.target.checked);
                setPreview(null);
              }}
            >
              {t('monitors.consolidate.grayZone')}
            </Checkbox>
            <Button loading={loading} onClick={() => void loadPreview(grayZone)}>
              {t('monitors.consolidate.preview')}
            </Button>
            <Popconfirm
              title={t('monitors.consolidate.confirmTitle', { count: preview?.edges.length ?? 0 })}
              okText={t('monitors.consolidate.confirmOk')}
              disabled={!preview?.edges.length}
              onConfirm={async () => {
                setApplying(true);
                try {
                  const result = await applyMonitorDevelopmentConsolidations(monitorId, grayZone);
                  setPreview(result);
                  message.success(t('monitors.consolidate.merged', { count: result.merged }));
                } catch (e) {
                  message.error(e instanceof ApiError ? e.message : t('monitors.consolidate.mergeFailed'));
                } finally {
                  setApplying(false);
                }
              }}
            >
              <Button
                type="primary"
                danger
                loading={applying}
                disabled={!preview?.edges.length}
              >
                {t('monitors.consolidate.confirmOk')}
              </Button>
            </Popconfirm>
          </Space>
        }
      >
        <Alert
          type="info"
          showIcon
          style={{ marginBottom: 12 }}
          message={t('monitors.consolidate.alert')}
        />
        {preview ? (
          <Space wrap size={16} style={{ marginBottom: 12 }}>
            <Typography.Text>{t('monitors.consolidate.scanned', { count: preview.scanned })}</Typography.Text>
            <Typography.Text>{t('monitors.consolidate.planned', { count: preview.edges.length })}</Typography.Text>
            <Typography.Text>{t('monitors.consolidate.grayPairs', { count: preview.grayZonePairsConsidered })}</Typography.Text>
            {typeof preview.merged === 'number' ? (
              <Typography.Text>{t('monitors.consolidate.mergedCount', { count: preview.merged })}</Typography.Text>
            ) : null}
          </Space>
        ) : (
          <Typography.Text type="secondary">{t('monitors.consolidate.notPreviewed')}</Typography.Text>
        )}
        <Table
          rowKey={(row) => `${row.keeperId}:${row.loserId}:${row.reason}`}
          size="small"
          loading={loading}
          pagination={false}
          dataSource={preview?.edges ?? []}
          columns={edgeColumns}
          locale={{ emptyText: t('monitors.consolidate.emptyEdges') }}
        />
      </Card>

      {preview && preview.grayZonePairs.length > 0 && !grayZone ? (
        <Card title={t('monitors.consolidate.grayCard')}>
          <Table
            rowKey={(row) => `${row.keeperId}:${row.loserId}`}
            size="small"
            pagination={false}
            dataSource={preview.grayZonePairs}
            columns={[
              {
                title: t('monitors.consolidate.colKeepCandidate'),
                dataIndex: 'keeperTitle',
                render: (value, row) => value || row.keeperId,
              },
              {
                title: t('monitors.consolidate.colMaybeAbsorb'),
                dataIndex: 'loserTitle',
                render: (value, row) => value || row.loserId,
              },
              {
                title: t('monitors.consolidate.colCosine'),
                dataIndex: 'score',
                width: 90,
                render: (value) => formatScore(value),
              },
            ]}
          />
        </Card>
      ) : null}
    </Space>
  );
}
