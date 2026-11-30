import { useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import type { ActionType, ProColumns, ProFormInstance } from '@ant-design/pro-components';
import { ModalForm, ProFormSelect, ProTable } from '@ant-design/pro-components';
import { Button, Popconfirm, Tag, message } from 'antd';
import { deleteMonitor, getMonitor, listMonitors } from '@/features/monitors/api';
import {
  previewOfficialI18n,
  promoteOfficialMonitor,
} from '@/features/official-monitors/api';
import {
  OfficialCopyI18nFields,
  applyOfficialCopyI18nPreview,
  seedOfficialCopyI18nClient,
  type OfficialCopyI18nFormValues,
} from '@/features/official-monitors/OfficialCopyI18nFields';
import { publicCategoryOptions } from '@/shared/constants/official-monitor-labels';
import { CREATE_STATUSES } from '@/shared/constants';
import { formatDateTime } from '@/shared/utils';
import {
  resolveSourceCoverageStatus,
  sourceCoverageColor,
  sourceCoverageLabel,
} from '@/shared/utils/sourceCoverage';
import type { AdminMonitorListItem } from '@/shared/types';
import { ApiError } from '@/shared/api/http';
import { useTranslation } from 'react-i18next';

const createStatusColor: Record<string, string> = {
  ready: 'success',
  processing: 'processing',
  failed: 'error',
};

export function MonitorsPage() {
  const { t } = useTranslation();
  const actionRef = useRef<ActionType>();
  const promoteFormRef = useRef<ProFormInstance>();
  const [searchParams] = useSearchParams();
  const presetUserId = searchParams.get('userId') ?? undefined;
  const [promoteRow, setPromoteRow] = useState<AdminMonitorListItem | null>(null);
  const [promoteOpen, setPromoteOpen] = useState(false);
  const [promoteSource, setPromoteSource] = useState({ title: '', description: '' });
  const [translating, setTranslating] = useState(false);

  const openPromote = async (row: AdminMonitorListItem) => {
    setPromoteRow(row);
    setPromoteOpen(true);
    try {
      const detail = await getMonitor(row.id);
      const title = detail.title || row.title || '';
      const description = detail.description || detail.topicPrompt || '';
      setPromoteSource({ title, description });
      const seeded = seedOfficialCopyI18nClient(title, description);
      promoteFormRef.current?.setFieldsValue(seeded);
    } catch (e) {
      message.error(e instanceof ApiError ? e.message : t('monitors.page.loadDetailFailed'));
      setPromoteOpen(false);
      setPromoteRow(null);
    }
  };

  const columns: ProColumns<AdminMonitorListItem>[] = [
    {
      title: t('monitors.page.colTitle'),
      dataIndex: 'title',
      ellipsis: true,
      render: (_, row) => (
        <span style={{ display: 'inline-flex', gap: 8, alignItems: 'center' }}>
          <Link to={`/monitors/${row.id}`}>{row.title || t('monitors.page.untitled')}</Link>
          {row.isOfficial ? <Tag color="gold">{t('monitors.page.officialTag')}</Tag> : null}
        </span>
      ),
    },
    { title: t('monitors.page.colTopic'), dataIndex: 'topicPrompt', ellipsis: true, search: false },
    {
      title: t('monitors.page.officialTag'),
      dataIndex: 'isOfficial',
      valueType: 'select',
      valueEnum: {
        true: { text: t('monitors.page.onlyOfficial') },
        false: { text: t('monitors.page.onlyNormal') },
      },
      hideInTable: true,
    },
    {
      title: t('monitors.page.colOwner'),
      dataIndex: ['owner', 'email'],
      render: (_, row) => row.owner.email || row.owner.username || row.userId,
    },
    {
      title: t('monitors.page.colOwnerEmail'),
      dataIndex: 'ownerEmail',
      hideInTable: true,
    },
    {
      title: t('monitors.page.colUserId'),
      dataIndex: 'userId',
      hideInTable: true,
      initialValue: presetUserId,
    },
    {
      title: t('monitors.page.colCreateStatus'),
      dataIndex: 'createStatus',
      valueType: 'select',
      valueEnum: Object.fromEntries(CREATE_STATUSES.map((s) => [s, { text: s }])),
      render: (_, row) => (
        <Tag color={createStatusColor[row.createStatus] ?? 'default'}>{row.createStatus}</Tag>
      ),
    },
    { title: t('monitors.page.colSourceCount'), dataIndex: 'sourceCount', search: false, width: 80 },
    {
      title: t('monitors.page.colCoverage'),
      dataIndex: 'sourceCoverageStatus',
      search: false,
      width: 120,
      render: (_, row) => {
        const status = resolveSourceCoverageStatus(row.sourceCoverageStatus, row.sourceCount);
        return <Tag color={sourceCoverageColor[status]}>{sourceCoverageLabel(status)}</Tag>;
      },
    },
    {
      title: t('monitors.page.colCreatedAt'),
      dataIndex: 'createdAt',
      search: false,
      width: 180,
      render: (_, row) => formatDateTime(row.createdAt),
    },
    {
      title: t('monitors.page.colActions'),
      valueType: 'option',
      width: 220,
      render: (_, row) => {
        const actions = [
          <Link key="detail" to={`/monitors/${row.id}`}>
            {t('monitors.page.detail')}
          </Link>,
        ];
        if (!row.isOfficial && row.createStatus === 'ready') {
          actions.push(
            <Button key="promote" type="link" size="small" onClick={() => void openPromote(row)}>
              {t('monitors.page.promote')}
            </Button>,
          );
        } else if (row.isOfficial) {
          actions.push(
            <Link key="official" to="/official-monitors">
              {t('monitors.page.manageOfficial')}
            </Link>,
          );
        }
        actions.push(
          <Popconfirm
            key="delete"
            title={t('monitors.page.confirmDelete')}
            onConfirm={async () => {
              try {
                await deleteMonitor(row.id);
                message.success(t('monitors.page.deleted'));
                actionRef.current?.reload();
              } catch (e) {
                message.error(e instanceof ApiError ? e.message : t('monitors.page.deleteFailed'));
              }
            }}
          >
            <Button type="link" danger size="small">
              {t('monitors.page.delete')}
            </Button>
          </Popconfirm>,
        );
        return actions;
      },
    },
  ];

  return (
    <>
      <ProTable<AdminMonitorListItem>
        headerTitle={t('monitors.page.headerTitle')}
        actionRef={actionRef}
        rowKey="id"
        columns={columns}
        search={{ labelWidth: 'auto' }}
        params={{ userId: presetUserId }}
        request={async (params) => {
          const officialRaw = params.isOfficial;
          const isOfficial =
            officialRaw === true || officialRaw === 'true'
              ? true
              : officialRaw === false || officialRaw === 'false'
                ? false
                : undefined;
          const res = await listMonitors({
            page: params.current ?? 1,
            pageSize: params.pageSize ?? 20,
            search: typeof params.title === 'string' ? params.title : undefined,
            ownerEmail: typeof params.ownerEmail === 'string' ? params.ownerEmail : undefined,
            createStatus:
              typeof params.createStatus === 'string' ? params.createStatus : undefined,
            isOfficial,
            userId:
              (typeof params.userId === 'string' && params.userId.trim()) ||
              presetUserId ||
              undefined,
          });
          return { data: res.items, total: res.total, success: true };
        }}
        pagination={{ defaultPageSize: 20 }}
      />

      <ModalForm<OfficialCopyI18nFormValues & { publicCategory?: string }>
        title={t('monitors.page.promoteTitle')}
        open={promoteOpen}
        formRef={promoteFormRef}
        onOpenChange={(open) => {
          setPromoteOpen(open);
          if (!open) {
            setPromoteRow(null);
            setPromoteSource({ title: '', description: '' });
          }
        }}
        modalProps={{ destroyOnClose: true }}
        width={720}
        submitter={{ searchConfig: { submitText: t('monitors.page.promoteConfirm') } }}
        onFinish={async (values) => {
          if (!promoteRow) return false;
          if (!values.publicCategory) {
            message.error(t('monitors.page.pickCategory'));
            return false;
          }
          try {
            await promoteOfficialMonitor({
              monitorId: promoteRow.id,
              publicCategory: values.publicCategory,
              titleI18n: values.titleI18n ?? {},
              descriptionI18n: values.descriptionI18n ?? {},
            });
            message.success(t('monitors.page.promoted'));
            actionRef.current?.reload();
            return true;
          } catch (e) {
            message.error(e instanceof ApiError ? e.message : t('monitors.page.promoteFailed'));
            return false;
          }
        }}
      >
        <p style={{ marginBottom: 12, color: 'rgba(0,0,0,0.65)' }}>
          {t('monitors.page.promoteIntro')}
        </p>
        <ProFormSelect
          name="publicCategory"
          label={t('monitors.page.colCategory')}
          options={publicCategoryOptions()}
          rules={[{ required: true, message: t('monitors.page.pickCategory') }]}
          placeholder={t('monitors.page.pleaseSelect')}
        />
        <OfficialCopyI18nFields
          translating={translating}
          onAutoTranslate={async () => {
            const current = promoteFormRef.current?.getFieldsValue?.() as
              | OfficialCopyI18nFormValues
              | undefined;
            setTranslating(true);
            try {
              const preview = await previewOfficialI18n({
                title: promoteSource.title,
                description: promoteSource.description,
                titleI18n: current?.titleI18n,
                descriptionI18n: current?.descriptionI18n,
              });
              promoteFormRef.current?.setFieldsValue(applyOfficialCopyI18nPreview(preview));
              message.success(t('monitors.page.translated'));
            } catch (e) {
              message.error(e instanceof ApiError ? e.message : t('monitors.page.translateFailed'));
            } finally {
              setTranslating(false);
            }
          }}
        />
      </ModalForm>
    </>
  );
}
