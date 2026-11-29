import { useRef, useState, useMemo, type Key } from 'react';
import { Link } from 'react-router-dom';
import type { ActionType, ProColumns } from '@ant-design/pro-components';
import { ProTable } from '@ant-design/pro-components';
import { InboxOutlined } from '@ant-design/icons';
import { Button, Drawer, Form, Modal, Progress, Space, Tag, Typography, Upload, message } from 'antd';
import {
  batchDeleteSources,
  batchUpdateSourcesEnabled,
  createSource,
  deleteSource,
  exportSourcesJson,
  getSource,
  importSourcesJson,
  listSourcesPage,
  updateSource,
} from '@/features/sources/api';
import { SourceDetailExpand } from '@/features/sources/SourceDetailExpand';
import { ReindexSourceProfilesModal } from '@/features/sources/ReindexSourceProfilesModal';
import {
  accumulateImportStats,
  emptyImportStats,
  extractSourcesFromImportText,
  readSourcesFromJsonFile,
  submitSourcesBatched,
} from '@/features/sources/import-utils';
import { buildSourcePayload, defaultCreateFormValues, sourceToFormValues, SourceFormFields } from '@/features/sources/SourceFormFields';
import {
  sourceStatusFilterEnum,
  sourceAdmissionLabel,
  sourceBindingPollLabel,
} from '@/shared/constants/source-status-labels';
import { formatDateTime } from '@/shared/utils';
import type { AdminSource } from '@/shared/types';
import { ApiError } from '@/shared/api/http';
import { useTranslation } from 'react-i18next';

export function SourcesPage() {
  const { t } = useTranslation();
  const actionRef = useRef<ActionType>();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form] = Form.useForm();
  const [saving, setSaving] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [importText, setImportText] = useState('');
  const importFilesRef = useRef<File[]>([]);
  const [importFileCount, setImportFileCount] = useState(0);
  const [importUploadKey, setImportUploadKey] = useState(0);
  const [importing, setImporting] = useState(false);
  const [importProgressPct, setImportProgressPct] = useState(0);
  const [importProgressLabel, setImportProgressLabel] = useState('');
  const [selectedRowKeys, setSelectedRowKeys] = useState<Key[]>([]);
  const [tableData, setTableData] = useState<AdminSource[]>([]);
  const [batchDeleting, setBatchDeleting] = useState(false);
  const [batchToggling, setBatchToggling] = useState(false);
  const [reindexOpen, setReindexOpen] = useState(false);

  function resetImportState() {
    setImportText('');
    importFilesRef.current = [];
    setImportFileCount(0);
    setImportProgressPct(0);
    setImportProgressLabel('');
    setImportUploadKey((k) => k + 1);
  }

  function clearImportFiles() {
    importFilesRef.current = [];
    setImportFileCount(0);
    setImportUploadKey((k) => k + 1);
  }

  async function runImport() {
    let textSources: unknown[];
    try {
      textSources = extractSourcesFromImportText(importText);
    } catch {
      message.error(t('sources.page.importFailed'));
      return;
    }

    const files = importFilesRef.current;
    if (textSources.length === 0 && files.length === 0) {
      message.warning(t('sources.page.pickImport'));
      return;
    }

    const totalSteps = (textSources.length > 0 ? 1 : 0) + files.length;
    let step = 0;

    setImporting(true);
    setImportProgressPct(0);
    setImportProgressLabel('');

    try {
      let stats = emptyImportStats();

      if (textSources.length > 0) {
        setImportProgressLabel(t('sources.page.importingPasted'));
        stats = accumulateImportStats(stats, await submitSourcesBatched(textSources, importSourcesJson));
        step += 1;
        setImportProgressPct(Math.round((step / totalSteps) * 100));
      }

      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        setImportProgressLabel(t('sources.page.importingFile', { index: i + 1, total: files.length, name: file.name }));
        let sources: unknown[];
        try {
          sources = await readSourcesFromJsonFile(file);
        } catch {
          message.error(t('sources.page.fileInvalid', { name: file.name }));
          return;
        }
        stats = accumulateImportStats(stats, await submitSourcesBatched(sources, importSourcesJson));
        step += 1;
        setImportProgressPct(Math.round((step / totalSteps) * 100));
      }

      const { created, updated, skippedDuplicate, failedCount } = stats;
      if (failedCount > 0) {
        message.warning(
          t('sources.page.importDoneFailed', { created, updated, skippedDuplicate, failedCount }),
        );
      } else {
        message.success(t('sources.page.importDone', { created, updated, skippedDuplicate }));
      }
      setImportOpen(false);
      resetImportState();
      actionRef.current?.reload();
    } catch (e) {
      message.error(e instanceof ApiError ? e.message : t('sources.page.importFailed'));
    } finally {
      setImporting(false);
      setImportProgressPct(0);
      setImportProgressLabel('');
    }
  }

  async function openCreate() {
    setEditingId(null);
    form.resetFields();
    form.setFieldsValue(defaultCreateFormValues());
    setDrawerOpen(true);
  }

  async function runBatchUpdateEnabled(ids: string[], enabled: boolean, onDone?: () => void) {
    if (!ids.length) return;
    setBatchToggling(true);
    try {
      const { updated } = await batchUpdateSourcesEnabled(ids, enabled);
      message.success(
        enabled ? t('sources.page.batchEnabled', { count: updated }) : t('sources.page.batchDisabled', { count: updated }),
      );
      setSelectedRowKeys([]);
      onDone?.();
      actionRef.current?.reload();
    } catch (e) {
      message.error(e instanceof ApiError ? e.message : t('sources.page.updateFailed'));
    } finally {
      setBatchToggling(false);
    }
  }

  function confirmBatchDelete(ids: string[], onDone?: () => void) {
    Modal.confirm({
      title: t('sources.page.confirmBatchDelete', { count: ids.length }),
      okButtonProps: { danger: true },
      onOk: async () => {
        setBatchDeleting(true);
        try {
          const { deleted } = await batchDeleteSources(ids);
          message.success(t('sources.page.batchDeleted', { count: deleted }));
          setSelectedRowKeys([]);
          onDone?.();
          actionRef.current?.reload();
        } catch (e) {
          message.error(e instanceof ApiError ? e.message : t('sources.page.deleteFailed'));
        } finally {
          setBatchDeleting(false);
        }
      },
    });
  }

  async function openEdit(id: string) {
    try {
      const source = await getSource(id);
      setEditingId(id);
      form.setFieldsValue(sourceToFormValues(source));
      setDrawerOpen(true);
    } catch (e) {
      message.error(e instanceof ApiError ? e.message : t('sources.page.loadFailed'));
    }
  }

  function parseEnabledFilter(value: unknown): boolean | undefined {
    if (value === true || value === 'true' || value === '1') return true;
    if (value === false || value === 'false' || value === '0') return false;
    return undefined;
  }

  const kindValueEnum = useMemo(
    () => ({
      rss: { text: 'rss' },
      social: { text: t('sources.page.kindSocial') },
      web: { text: t('sources.page.kindWeb') },
    }),
    [t],
  );

  const socialPlatformValueEnum = useMemo(
    () => ({
      x: { text: t('sources.page.socialX') },
      truthsocial: { text: t('sources.page.socialTruth') },
    }),
    [t],
  );

  const enabledValueEnum = useMemo(() => sourceStatusFilterEnum(), [t]);

  const columns: ProColumns<AdminSource>[] = useMemo(
    () => [
      {
        title: t('sources.page.colName'),
        dataIndex: 'displayName',
        ellipsis: true,
        search: false,
      },
      {
        title: t('sources.page.colKind'),
        dataIndex: 'kind',
        width: 140,
        valueType: 'select',
        valueEnum: kindValueEnum,
        render: (_, row) => {
          if (row.kind === 'web') return t('sources.page.kindWeb');
          if (row.kind !== 'social') return row.kind;
          const platform =
            typeof (row.social as { platform?: string })?.platform === 'string'
              ? String((row.social as { platform?: string }).platform)
              : 'x';
          if (platform === 'truthsocial') return t('sources.page.socialTruth');
          if (platform === 'x') return t('sources.page.socialX');
          return t('sources.page.kindSocial');
        },
      },
      {
        title: t('sources.page.colPlatform'),
        dataIndex: 'socialPlatform',
        width: 160,
        valueType: 'select',
        valueEnum: socialPlatformValueEnum,
        hideInTable: true,
      },
      {
        title: t('sources.page.colStatus'),
        dataIndex: 'enabled',
        width: 220,
        valueType: 'select',
        valueEnum: enabledValueEnum,
        tooltip: t('sources.page.statusTooltip'),
        render: (_, row) => (
          <Space size={4} wrap>
            <Tag color={row.enabled ? 'success' : 'error'}>{sourceAdmissionLabel(row.enabled)}</Tag>
            {row.enabled ? (
              <Tag color={(row.monitoredByCount ?? 0) > 0 ? 'blue' : 'default'}>
                {sourceBindingPollLabel(row.monitoredByCount ?? 0)}
              </Tag>
            ) : null}
          </Space>
        ),
      },
      {
        title: t('sources.page.colExpandOrigin'),
        dataIndex: 'expandMonitorId',
        width: 120,
        search: false,
        tooltip: t('sources.page.expandOriginTooltip'),
        render: (_, row) =>
          row.expandOrigin?.monitorId ? (
            <Link to={`/monitors/${row.expandOrigin.monitorId}`}>{t('sources.page.viewMonitor')}</Link>
          ) : (
            '—'
          ),
      },
      {
        title: t('sources.page.colCreatedAt'),
        dataIndex: 'createdAt',
        width: 180,
        sorter: true,
        search: false,
        render: (_, row) => formatDateTime(row.createdAt),
      },
      {
        title: t('sources.page.colUpdatedAt'),
        dataIndex: 'updatedAt',
        width: 180,
        sorter: true,
        search: false,
        render: (_, row) => formatDateTime(row.updatedAt),
      },
      {
        title: t('sources.page.colSearch'),
        dataIndex: 'search',
        hideInTable: true,
        fieldProps: {
          placeholder: t('sources.page.searchPlaceholder'),
        },
      },
      {
        title: t('sources.page.colActions'),
        valueType: 'option',
        width: 260,
        search: false,
        render: (_, row) => [
          <Link key="feed-items" to={`/feed-items?sourceId=${row.id}`}>
            {t('sources.page.viewItems')}
          </Link>,
          <Button key="edit" type="link" size="small" onClick={() => openEdit(row.id)}>
            {t('sources.page.edit')}
          </Button>,
          <Button
            key="toggle"
            type="link"
            size="small"
            danger={row.enabled}
            onClick={() => {
              const nextEnabled = !row.enabled;
              const run = async () => {
                try {
                  await updateSource(row.id, { enabled: nextEnabled });
                  message.success(nextEnabled ? t('sources.page.restored') : t('sources.page.hardDisabled'));
                  actionRef.current?.reload();
                } catch (e) {
                  message.error(e instanceof ApiError ? e.message : t('sources.page.updateFailed'));
                }
              };
              if (row.enabled) {
                Modal.confirm({
                  title: t('sources.page.confirmHardDisable'),
                  content:
                    t('sources.page.hardDisableContent'),
                  okText: t('sources.page.hardDisable'),
                  okButtonProps: { danger: true },
                  onOk: run,
                });
                return;
              }
              void run();
            }}
          >
            {row.enabled ? t('sources.page.hardDisable') : t('sources.page.restore')}
          </Button>,
          <Button
            key="delete"
            type="link"
            danger
            size="small"
            onClick={() => {
              Modal.confirm({
                title: t('sources.page.confirmDelete'),
                onOk: async () => {
                  await deleteSource(row.id);
                  message.success(t('sources.page.deleted'));
                  actionRef.current?.reload();
                },
              });
            }}
          >
            {t('sources.page.delete')}
          </Button>,
        ],
      },
    ],
    [enabledValueEnum, kindValueEnum, socialPlatformValueEnum, t],
  );

  return (
    <>
      <ProTable<AdminSource>
        headerTitle={t('sources.page.headerTitle')}
        actionRef={actionRef}
        rowKey="id"
        search={{ labelWidth: 'auto', defaultCollapsed: false }}
        columns={columns}
        toolBarRender={() => [
          <Button key="reindex" onClick={() => setReindexOpen(true)}>
            {t('sources.page.reindexProfiles')}
          </Button>,
          <Button
            key="export"
            onClick={async () => {
              try {
                const data = await exportSourcesJson();
                const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = 'sources-export.json';
                a.click();
                URL.revokeObjectURL(url);
              } catch (e) {
                message.error(e instanceof ApiError ? e.message : t('sources.page.exportFailed'));
              }
            }}
          >
            {t('sources.page.exportJson')}
          </Button>,
          <Button key="import" onClick={() => setImportOpen(true)}>
            {t('sources.page.importJson')}
          </Button>,
          <Button key="create" type="primary" onClick={openCreate}>
            {t('sources.page.create')}
          </Button>,
        ]}
        request={async (params, sort) => {
          let sortBy: 'displayName' | 'updatedAt' | 'createdAt' = 'displayName';
          let sortOrder: 'asc' | 'desc' = 'asc';
          if (sort?.createdAt) {
            sortBy = 'createdAt';
            sortOrder = sort.createdAt === 'ascend' ? 'asc' : 'desc';
          } else if (sort?.updatedAt) {
            sortBy = 'updatedAt';
            sortOrder = sort.updatedAt === 'ascend' ? 'asc' : 'desc';
          }

          const res = await listSourcesPage({
            page: params.current ?? 1,
            pageSize: params.pageSize ?? 20,
            includeDisabled: true,
            search: typeof params.search === 'string' && params.search.trim() ? params.search.trim() : undefined,
            kind: typeof params.kind === 'string' && params.kind ? params.kind : undefined,
            socialPlatform: typeof params.socialPlatform === 'string' && params.socialPlatform ? params.socialPlatform : undefined,
            enabled: parseEnabledFilter(params.enabled),
            sortBy,
            sortOrder,
          });
          setTableData(res.items);
          return { data: res.items, total: res.total, success: true };
        }}
        pagination={{ defaultPageSize: 20, showSizeChanger: true, pageSizeOptions: [10, 20, 50, 100] }}
        expandable={{
          expandedRowRender: (record) => <SourceDetailExpand source={record} />,
          rowExpandable: () => true,
        }}
        rowSelection={{
          selectedRowKeys,
          preserveSelectedRowKeys: false,
          onChange: (keys) => setSelectedRowKeys(keys),
        }}
        tableAlertRender={({ selectedRowKeys: keys }) => (
          <Space size={16} wrap>
            <span>{t('sources.page.selectedCount', { count: keys.length })}</span>
            {tableData.length > 0 && keys.length < tableData.length ? (
              <Button type="link" size="small" onClick={() => setSelectedRowKeys(tableData.map((s) => s.id))}>
                {t('sources.page.selectAllPage', { count: tableData.length })}
              </Button>
            ) : null}
          </Space>
        )}
        tableAlertOptionRender={({ selectedRowKeys: keys, onCleanSelected }) => (
          <Space size={16} wrap>
            <Button size="small" type="link" onClick={onCleanSelected}>
              {t('sources.page.clearSelection')}
            </Button>
            <Button
              size="small"
              loading={batchToggling}
              disabled={keys.length === 0}
              onClick={() => runBatchUpdateEnabled(keys as string[], true, onCleanSelected)}
            >
              {t('sources.page.batchRestore')}
            </Button>
            <Button
              size="small"
              danger
              loading={batchToggling}
              disabled={keys.length === 0}
              onClick={() => {
                Modal.confirm({
                  title: t('sources.page.confirmBatchHardDisable', { count: keys.length }),
                  content: t('sources.page.batchHardDisableContent'),
                  okText: t('sources.page.hardDisable'),
                  okButtonProps: { danger: true },
                  onOk: () => runBatchUpdateEnabled(keys as string[], false, onCleanSelected),
                });
              }}
            >
              {t('sources.page.batchHardDisable')}
            </Button>
            <Button
              size="small"
              danger
              loading={batchDeleting}
              disabled={keys.length === 0}
              onClick={() => confirmBatchDelete(keys as string[], onCleanSelected)}
            >
              {t('sources.page.batchDelete')}
            </Button>
          </Space>
        )}
      />

      <ReindexSourceProfilesModal open={reindexOpen} onClose={() => setReindexOpen(false)} />

      <Drawer
        title={editingId ? t('sources.page.editTitle') : t('sources.page.create')}
        width={640}
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        destroyOnClose
        extra={
          <Button type="primary" loading={saving} onClick={() => form.submit()}>
            {t('sources.page.save')}
          </Button>
        }
      >
        <Form
          form={form}
          layout="vertical"
          onFinish={async (values) => {
            setSaving(true);
            try {
              const payload = buildSourcePayload(values, !editingId);
              if (editingId) {
                await updateSource(editingId, payload);
              } else {
                await createSource(payload);
              }
              message.success(t('sources.page.saved'));
              setDrawerOpen(false);
              actionRef.current?.reload();
            } catch (e) {
              message.error(e instanceof ApiError ? e.message : t('sources.page.saveFailed'));
            } finally {
              setSaving(false);
            }
          }}
        >
          <SourceFormFields />
        </Form>
      </Drawer>

      <Modal
        title={t('sources.page.importTitle')}
        open={importOpen}
        confirmLoading={importing}
        onCancel={() => {
          setImportOpen(false);
          resetImportState();
        }}
        onOk={runImport}
      >
        <Upload.Dragger
          key={importUploadKey}
          multiple
          showUploadList={false}
          accept=".json,application/json"
          beforeUpload={() => false}
          disabled={importing}
          onChange={({ fileList }) => {
            const files = fileList.map((f) => f.originFileObj).filter((f): f is File => !!f);
            importFilesRef.current = files;
            setImportFileCount(files.length);
          }}
          style={{ marginBottom: 8 }}
        >
          <p className="ant-upload-drag-icon">
            <InboxOutlined />
          </p>
          <p className="ant-upload-text">{t('sources.page.uploadText')}</p>
          <p className="ant-upload-hint">{t('sources.page.uploadHint')}</p>
        </Upload.Dragger>
        {importFileCount > 0 && (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
            <Typography.Text type="secondary">
              {t('sources.page.fileCount', { count: importFileCount })}
            </Typography.Text>
            <Button type="link" size="small" disabled={importing} onClick={clearImportFiles}>
              {t('sources.page.clearFiles')}
            </Button>
          </div>
        )}
        {importing && importProgressLabel && (
          <div style={{ marginBottom: 12 }}>
            <Typography.Text type="secondary" style={{ display: 'block', marginBottom: 4 }}>
              {importProgressLabel}
            </Typography.Text>
            <Progress percent={importProgressPct} size="small" status="active" />
          </div>
        )}
        <textarea
          value={importText}
          onChange={(e) => setImportText(e.target.value)}
          rows={10}
          style={{ width: '100%', fontFamily: 'monospace' }}
          placeholder={t('sources.page.pastePlaceholder')}
        />
      </Modal>
    </>
  );
}
