import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowDownOutlined, ArrowUpOutlined } from '@ant-design/icons';
import type { ActionType, ProColumns, ProFormInstance } from '@ant-design/pro-components';
import { ModalForm, ProFormSelect, ProTable } from '@ant-design/pro-components';
import { Button, InputNumber, Popconfirm, Space, Tag, Typography, Upload, message } from 'antd';
import ImgCrop from 'antd-img-crop';
import {
  backfillOfficialMonitorsI18n,
  demoteOfficialMonitor,
  listOfficialMonitors,
  patchOfficialMonitor,
  previewOfficialI18n,
  reorderOfficialMonitors,
  uploadOfficialMonitorCover,
} from '@/features/official-monitors/api';
import {
  OfficialCopyI18nFields,
  applyOfficialCopyI18nPreview,
  seedOfficialCopyI18nClient,
  type OfficialCopyI18nFormValues,
} from '@/features/official-monitors/OfficialCopyI18nFields';
import { formatDateTime } from '@/shared/utils';
import type { OfficialMonitorAdminItem } from '@/shared/types';
import { ApiError } from '@/shared/api/http';
import {
  publicCategoryOptions,
  publicCategoryLabel,
} from '@/shared/constants/official-monitor-labels';
import { useTranslation } from 'react-i18next';

/** Matches system auto-cover canvas (1200×800); discovery uses object-cover for wider crops */
const COVER_ASPECT = 3 / 2;

const statusColor: Record<string, string> = {
  ready: 'success',
  computing: 'processing',
  pending: 'default',
  failed: 'error',
  stale: 'warning',
};

export function OfficialMonitorsPage() {
  const { t } = useTranslation();
  const actionRef = useRef<ActionType>();
  const editFormRef = useRef<ProFormInstance>();
  const [editRow, setEditRow] = useState<OfficialMonitorAdminItem | null>(null);
  const [editOpen, setEditOpen] = useState(false);
  const [editCoverUrl, setEditCoverUrl] = useState('');
  const [coverUploading, setCoverUploading] = useState(false);
  const [translatingEdit, setTranslatingEdit] = useState(false);
  const [rows, setRows] = useState<OfficialMonitorAdminItem[]>([]);
  const [reordering, setReordering] = useState(false);
  const [backfilling, setBackfilling] = useState(false);

  async function backfillAllI18n() {
    try {
      setBackfilling(true);
      const result = await backfillOfficialMonitorsI18n();
      message.success(
        t('officialMonitors.page.scanned', { scanned: result.scanned, updated: result.updated }),
      );
      actionRef.current?.reload();
    } catch (e) {
      message.error(e instanceof ApiError ? e.message : t('officialMonitors.page.backfillFailed'));
    } finally {
      setBackfilling(false);
    }
  }

  async function saveDisplayOrder(id: string, value: number) {
    const current = rows.find((r) => r.id === id);
    if (!Number.isInteger(value) || value < 0 || current?.displayOrder === value) return;
    try {
      await patchOfficialMonitor(id, { displayOrder: value });
      actionRef.current?.reload();
    } catch (e) {
      message.error(e instanceof ApiError ? e.message : t('officialMonitors.page.orderUpdateFailed'));
    }
  }

  async function moveRow(index: number, dir: -1 | 1) {
    const next = index + dir;
    if (next < 0 || next >= rows.length) return;
    const orderedIds = rows.map((r) => r.id);
    const swap = orderedIds[index];
    orderedIds[index] = orderedIds[next];
    orderedIds[next] = swap;
    try {
      setReordering(true);
      await reorderOfficialMonitors(orderedIds);
      actionRef.current?.reload();
    } catch (e) {
      message.error(e instanceof ApiError ? e.message : t('officialMonitors.page.reorderFailed'));
    } finally {
      setReordering(false);
    }
  }

  const columns: ProColumns<OfficialMonitorAdminItem>[] = [
    {
      title: t('officialMonitors.page.colDisplayOrder'),
      dataIndex: 'displayOrder',
      width: 168,
      render: (_, row, index) => (
        <Space size={4}>
          <InputNumber
            key={`${row.id}-${row.displayOrder}`}
            min={0}
            max={999999}
            size="small"
            style={{ width: 72 }}
            defaultValue={row.displayOrder ?? 0}
            disabled={reordering}
            onPressEnter={(e) => {
              const v = Number((e.target as HTMLInputElement).value);
              void saveDisplayOrder(row.id, v);
            }}
            onBlur={(e) => {
              const v = Number((e.target as HTMLInputElement).value);
              void saveDisplayOrder(row.id, v);
            }}
          />
          <Button
            type="text"
            size="small"
            icon={<ArrowUpOutlined />}
            disabled={reordering || index === 0}
            onClick={() => void moveRow(index, -1)}
          />
          <Button
            type="text"
            size="small"
            icon={<ArrowDownOutlined />}
            disabled={reordering || index === rows.length - 1}
            onClick={() => void moveRow(index, 1)}
          />
        </Space>
      ),
    },
    {
      title: t('officialMonitors.page.colCover'),
      dataIndex: 'coverImageUrl',
      width: 88,
      render: (_, row) =>
        row.coverImageUrl ? (
          <img
            src={row.coverImageUrl}
            alt=""
            style={{
              width: 72,
              height: 48,
              objectFit: 'cover',
              borderRadius: 4,
              display: 'block',
              background: '#f5f5f5',
            }}
          />
        ) : (
          <Typography.Text type="secondary">—</Typography.Text>
        ),
    },
    {
      title: t('officialMonitors.page.colTitle'),
      dataIndex: 'title',
      ellipsis: true,
      render: (_, row) => (
        <span style={{ display: 'inline-flex', gap: 8, alignItems: 'center' }}>
          <Link to={`/monitors/${row.id}`}>{row.title || t('officialMonitors.page.untitled')}</Link>
          <Tag color="gold">{t('officialMonitors.page.officialTag')}</Tag>
        </span>
      ),
    },
    {
      title: t('officialMonitors.page.colCategory'),
      dataIndex: 'publicCategory',
      width: 100,
      render: (_, row) =>
        publicCategoryLabel(row.publicCategory),
    },
    { title: t('officialMonitors.page.colTopic'), dataIndex: 'topicPrompt', ellipsis: true },
    {
      title: t('officialMonitors.page.colZhTitle'),
      dataIndex: ['titleI18n', 'zh-CN'],
      ellipsis: true,
      width: 140,
      render: (_, row) => row.titleI18n?.['zh-CN'] || '—',
    },
    {
      title: t('officialMonitors.page.colRunState'),
      dataIndex: 'pausedAt',
      width: 100,
      render: (_, row) => (
        <Tag color={row.pausedAt ? 'warning' : 'success'}>{row.pausedAt ? t('officialMonitors.page.paused') : t('officialMonitors.page.running')}</Tag>
      ),
    },
    {
      title: t('officialMonitors.page.colCreateStatus'),
      dataIndex: 'createStatus',
      width: 110,
      render: (_, row) => (
        <Tag color={statusColor[row.createStatus] ?? 'default'}>{row.createStatus}</Tag>
      ),
    },
    { title: t('officialMonitors.page.colSourceCount'), dataIndex: 'sourceCount', width: 80 },
    { title: t('officialMonitors.page.colSubscriberCount'), dataIndex: 'subscriberCount', width: 80 },
    {
      title: t('officialMonitors.page.colCreatedAt'),
      dataIndex: 'createdAt',
      width: 180,
      render: (_, row) => formatDateTime(row.createdAt),
    },
    {
      title: t('officialMonitors.page.colActions'),
      valueType: 'option',
      width: 280,
      render: (_, row) => [
        <Link key="detail" to={`/monitors/${row.id}`}>
          {t('officialMonitors.page.detail')}
        </Link>,
        <Button
          key="i18n"
          type="link"
          size="small"
          onClick={() => {
            setEditRow(row);
            setEditCoverUrl(row.coverImageUrl?.trim() || '');
            setEditOpen(true);
          }}
        >
          {t('officialMonitors.page.edit')}
        </Button>,
        <Button
          key="pause"
          type="link"
          size="small"
          onClick={async () => {
            try {
              await patchOfficialMonitor(row.id, { paused: !row.pausedAt });
              message.success(row.pausedAt ? t('officialMonitors.page.resumed') : t('officialMonitors.page.paused'));
              actionRef.current?.reload();
            } catch (e) {
              message.error(e instanceof ApiError ? e.message : t('officialMonitors.page.opFailed'));
            }
          }}
        >
          {row.pausedAt ? t('officialMonitors.page.resume') : t('officialMonitors.page.pause')}
        </Button>,
        <Popconfirm
          key="demote"
          title={t('officialMonitors.page.demoteConfirm')}
          onConfirm={async () => {
            try {
              await demoteOfficialMonitor(row.id);
              message.success(t('officialMonitors.page.demoted'));
              actionRef.current?.reload();
            } catch (e) {
              message.error(e instanceof ApiError ? e.message : t('officialMonitors.page.opFailed'));
            }
          }}
        >
          <Button type="link" size="small">
            {t('officialMonitors.page.demote')}
          </Button>
        </Popconfirm>,
      ],
    },
  ];

  return (
    <>
      <ProTable<OfficialMonitorAdminItem>
        headerTitle={t('officialMonitors.page.headerTitle')}
        actionRef={actionRef}
        rowKey="id"
        columns={columns}
        search={false}
        options={{ density: true, reload: true, setting: true }}
        request={async () => {
          const items = await listOfficialMonitors();
          setRows(items);
          return { data: items, total: items.length, success: true };
        }}
        pagination={false}
        toolBarRender={() => [
          <Popconfirm
            key="backfill-i18n"
            title={t('officialMonitors.page.backfillTitle')}
            description={t('officialMonitors.page.backfillDesc')}
            okText={t('officialMonitors.page.backfillOk')}
            cancelText={t('common.cancel')}
            onConfirm={() => void backfillAllI18n()}
          >
            <Button loading={backfilling}>{t('officialMonitors.page.backfillAll')}</Button>
          </Popconfirm>,
        ]}
        tableExtraRender={() => (
          <Typography.Paragraph type="secondary" style={{ marginBottom: 12 }}>
            {t('officialMonitors.page.hintBefore')}
            <Link to="/monitors"> {t('officialMonitors.page.hintLink')} </Link>
            {t('officialMonitors.page.hintAfter')}
          </Typography.Paragraph>
        )}
      />

      <ModalForm<OfficialCopyI18nFormValues & { publicCategory?: string }>
        title={t('officialMonitors.page.editTitle')}
        open={editOpen}
        formRef={editFormRef}
        initialValues={
          editRow
            ? {
                titleI18n: editRow.titleI18n ?? {},
                descriptionI18n: editRow.descriptionI18n ?? {},
                publicCategory: editRow.publicCategory ?? 'other',
              }
            : undefined
        }
        onOpenChange={(open) => {
          setEditOpen(open);
          if (!open) {
            setEditRow(null);
            setEditCoverUrl('');
            setCoverUploading(false);
          }
        }}
        modalProps={{ destroyOnClose: true }}
        width={720}
        onFinish={async (values) => {
          if (!editRow) return false;
          try {
            await patchOfficialMonitor(editRow.id, {
              titleI18n: values.titleI18n ?? {},
              descriptionI18n: values.descriptionI18n ?? {},
              publicCategory: values.publicCategory ?? 'other',
              coverImageUrl: editCoverUrl.trim(),
            });
            message.success(t('officialMonitors.page.updated'));
            actionRef.current?.reload();
            return true;
          } catch (e) {
            message.error(e instanceof ApiError ? e.message : t('officialMonitors.page.updateFailed'));
            return false;
          }
        }}
      >
        <ProFormSelect
          name="publicCategory"
          label={t('officialMonitors.page.colCategory')}
          options={publicCategoryOptions()}
          rules={[{ required: true, message: t('officialMonitors.page.pickCategory') }]}
        />
        <Typography.Paragraph strong style={{ marginBottom: 8 }}>
          {t('officialMonitors.page.coverImage')}
        </Typography.Paragraph>
        <Typography.Paragraph type="secondary" style={{ marginTop: 0, marginBottom: 12 }}>
          {t('officialMonitors.page.coverHint')}
        </Typography.Paragraph>
        <Space align="start" style={{ marginBottom: 24 }}>
          {editCoverUrl ? (
            <img
              src={editCoverUrl}
              alt=""
              style={{
                width: 180,
                height: 120,
                objectFit: 'cover',
                borderRadius: 6,
                background: '#f5f5f5',
                display: 'block',
              }}
            />
          ) : (
            <div
              style={{
                width: 180,
                height: 120,
                borderRadius: 6,
                background: '#f5f5f5',
                color: '#999',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: 12,
              }}
            >
              {t('officialMonitors.page.noCover')}
            </div>
          )}
          <Space direction="vertical">
            <ImgCrop
              aspect={COVER_ASPECT}
              quality={0.92}
              modalTitle={t('officialMonitors.page.cropTitle')}
              modalOk={t('officialMonitors.page.cropOk')}
              modalCancel={t('common.cancel')}
            >
              <Upload
                accept="image/jpeg,image/png,image/webp"
                showUploadList={false}
                disabled={coverUploading}
                beforeUpload={async (file) => {
                  setCoverUploading(true);
                  try {
                    const res = await uploadOfficialMonitorCover(file as File);
                    setEditCoverUrl(res.coverImageUrl);
                    message.success(t('officialMonitors.page.coverUploaded'));
                  } catch (e) {
                    message.error(e instanceof ApiError ? e.message : t('officialMonitors.page.coverUploadFailed'));
                  } finally {
                    setCoverUploading(false);
                  }
                  return false;
                }}
              >
                <Button loading={coverUploading}>{t('officialMonitors.page.uploadCrop')}</Button>
              </Upload>
            </ImgCrop>
            {editCoverUrl ? (
              <Button
                type="link"
                danger
                style={{ padding: 0 }}
                onClick={() => setEditCoverUrl('')}
              >
                {t('officialMonitors.page.clearCover')}
              </Button>
            ) : null}
          </Space>
        </Space>
        <OfficialCopyI18nFields
          translating={translatingEdit}
          onAutoTranslate={async () => {
            if (!editRow) return;
            const current = editFormRef.current?.getFieldsValue?.() as
              | OfficialCopyI18nFormValues
              | undefined;
            const seeded = seedOfficialCopyI18nClient(
              editRow.title || '',
              editRow.description || editRow.topicPrompt || '',
            );
            setTranslatingEdit(true);
            try {
              const preview = await previewOfficialI18n({
                title: editRow.title || '',
                description: editRow.description || editRow.topicPrompt || '',
                titleI18n: { ...seeded.titleI18n, ...(current?.titleI18n ?? {}) },
                descriptionI18n: {
                  ...seeded.descriptionI18n,
                  ...(current?.descriptionI18n ?? {}),
                },
              });
              editFormRef.current?.setFieldsValue(applyOfficialCopyI18nPreview(preview));
              message.success(t('officialMonitors.page.translated'));
            } catch (e) {
              message.error(e instanceof ApiError ? e.message : t('officialMonitors.page.translateFailed'));
            } finally {
              setTranslatingEdit(false);
            }
          }}
        />
      </ModalForm>
    </>
  );
}
