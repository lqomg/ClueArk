import { useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import type { ActionType, ProColumns } from '@ant-design/pro-components';
import { ProTable } from '@ant-design/pro-components';
import { Typography, message, Popconfirm, Button } from 'antd';
import {
  listAlertNotifications,
  replayNotificationPush,
  replayNotificationRealtime,
} from '@/features/notifications/api';
import { formatDateTime } from '@/shared/utils';
import type { AdminAlertNotificationRow } from '@/shared/types';
import { ApiError } from '@/shared/api/http';
import { useTranslation } from 'react-i18next';

const HOUR_OPTIONS = [24, 72, 168] as const;

export function NotificationsPage() {
  const { t } = useTranslation();
  const actionRef = useRef<ActionType>();
  const [replayingPushId, setReplayingPushId] = useState<string | null>(null);
  const [replayingRealtimeId, setReplayingRealtimeId] = useState<string | null>(null);

  const handleReplayPush = async (notificationId: string) => {
    setReplayingPushId(notificationId);
    try {
      const res = await replayNotificationPush(notificationId);
      if (res.skipped) {
        message.warning(t('notifications.page.pushAlready', { jobId: res.jobId }));
      } else {
        message.success(t('notifications.page.pushEnqueued', { jobId: res.jobId }));
      }
    } catch (e) {
      message.error(e instanceof ApiError ? e.message : t('notifications.page.opFailed'));
    } finally {
      setReplayingPushId(null);
    }
  };

  const handleReplayRealtime = async (notificationId: string) => {
    setReplayingRealtimeId(notificationId);
    try {
      const res = await replayNotificationRealtime(notificationId);
      if (res.published) {
        message.success(t('notifications.page.realtimePublished'));
      } else {
        message.warning(t('notifications.page.realtimeNotPublished', { reason: res.reason ?? 'unknown' }));
      }
    } catch (e) {
      message.error(e instanceof ApiError ? e.message : t('notifications.page.opFailed'));
    } finally {
      setReplayingRealtimeId(null);
    }
  };

  const columns: ProColumns<AdminAlertNotificationRow>[] = useMemo(
    () => [
      {
        title: t('notifications.page.filterKeyword'),
        dataIndex: 'q',
        hideInTable: true,
        fieldProps: {
          placeholder: t('notifications.page.filterKeywordPlaceholder'),
          allowClear: true,
        },
      },
      {
        title: t('notifications.page.filterHours'),
        dataIndex: 'hours',
        hideInTable: true,
        valueType: 'select',
        initialValue: 168,
        valueEnum: Object.fromEntries(
          HOUR_OPTIONS.map((h) => [h, { text: t('notifications.page.lastHours', { hours: h }) }]),
        ),
        fieldProps: { allowClear: false },
      },
      {
        title: t('notifications.page.colRead'),
        dataIndex: 'read',
        hideInTable: true,
        valueType: 'select',
        valueEnum: {
          read: { text: t('notifications.page.readYes') },
          unread: { text: t('notifications.page.readNo') },
        },
        fieldProps: { allowClear: true, placeholder: t('notifications.page.filterReadAll') },
      },
      {
        title: t('notifications.page.filterMonitorId'),
        dataIndex: 'monitorId',
        hideInTable: true,
        fieldProps: {
          placeholder: t('notifications.page.filterMonitorIdPlaceholder'),
          allowClear: true,
        },
      },
      {
        title: t('notifications.page.colTitle'),
        dataIndex: 'title',
        ellipsis: true,
        search: false,
        render: (_, row) => row.title || '—',
      },
      {
        title: t('notifications.page.colBody'),
        dataIndex: 'body',
        ellipsis: true,
        search: false,
        render: (_, row) => row.body || '—',
      },
      {
        title: t('notifications.page.colMonitor'),
        dataIndex: 'monitorTitle',
        ellipsis: true,
        search: false,
        render: (_, row) => (
          <Link to={`/monitors/${row.monitorId}`}>{row.monitorTitle || row.monitorId}</Link>
        ),
      },
      {
        title: t('notifications.page.colUserId'),
        dataIndex: 'userId',
        width: 200,
        copyable: true,
        ellipsis: true,
        fieldProps: {
          placeholder: t('notifications.page.filterUserIdPlaceholder'),
          allowClear: true,
        },
      },
      {
        title: t('notifications.page.colAlertId'),
        dataIndex: 'alertId',
        width: 220,
        search: false,
        render: (_, row) =>
          row.alertId ? (
            <Typography.Text copyable={{ text: row.alertId }} style={{ fontSize: 12 }}>
              {row.alertId}
            </Typography.Text>
          ) : (
            '—'
          ),
      },
      {
        title: t('notifications.page.colRead'),
        dataIndex: 'readAt',
        width: 90,
        search: false,
        render: (_, row) => (row.readAt ? t('notifications.page.yes') : t('notifications.page.no')),
      },
      {
        title: t('notifications.page.colCreatedAt'),
        dataIndex: 'createdAt',
        width: 170,
        search: false,
        render: (_, row) => (row.createdAt ? formatDateTime(row.createdAt) : '—'),
      },
      {
        title: t('notifications.page.colActions'),
        valueType: 'option',
        width: 180,
        search: false,
        render: (_, row) => [
          <Popconfirm
            key="replay-realtime"
            title={t('notifications.page.replayRealtimeConfirm')}
            onConfirm={() => void handleReplayRealtime(row.id)}
          >
            <Button type="link" size="small" loading={replayingRealtimeId === row.id}>
              {t('notifications.page.replayRealtime')}
            </Button>
          </Popconfirm>,
          <Popconfirm
            key="replay-push"
            title={t('notifications.page.replayPushConfirm')}
            onConfirm={() => void handleReplayPush(row.id)}
          >
            <Button type="link" size="small" loading={replayingPushId === row.id}>
              {t('notifications.page.replayPush')}
            </Button>
          </Popconfirm>,
        ],
      },
    ],
    [replayingPushId, replayingRealtimeId, t],
  );

  return (
    <ProTable<AdminAlertNotificationRow>
      rowKey="id"
      headerTitle={t('notifications.page.title')}
      actionRef={actionRef}
      columns={columns}
      search={{ labelWidth: 'auto', defaultCollapsed: false }}
      pagination={{ defaultPageSize: 30, showSizeChanger: true }}
      request={async (params) => {
        const hoursRaw = Number(params.hours);
        const hours = Number.isFinite(hoursRaw) && hoursRaw > 0 ? hoursRaw : 168;
        const read =
          params.read === 'read' || params.read === 'unread' ? params.read : undefined;
        const res = await listAlertNotifications({
          page: params.current,
          pageSize: params.pageSize,
          hours,
          q: typeof params.q === 'string' ? params.q.trim() || undefined : undefined,
          monitorId:
            typeof params.monitorId === 'string' ? params.monitorId.trim() || undefined : undefined,
          userId: typeof params.userId === 'string' ? params.userId.trim() || undefined : undefined,
          read,
        });
        return {
          data: res.items,
          total: res.total,
          success: true,
        };
      }}
      onRequestError={() => undefined}
    />
  );
}
