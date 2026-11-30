import { useCallback, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import type { ActionType, ProColumns } from '@ant-design/pro-components';
import { ProTable } from '@ant-design/pro-components';
import {
  Button,
  Modal,
  Form,
  Input,
  Select,
  message,
  Tag,
  Drawer,
  Descriptions,
  Table,
  Space,
  Typography,
} from 'antd';
import {
  createUser,
  getUser,
  impersonateUser,
  listUsers,
  resetUserPassword,
  setUserActive,
  setUserRole,
} from '@/features/users/api';
import { useAuthStore } from '@/features/auth/authStore';
import { USER_ROLE } from '@/shared/constants';
import { formatDateTime } from '@/shared/utils';
import type { AdminUser, AdminUserDetail, AdminUserDevice } from '@/shared/types';
import { ApiError } from '@/shared/api/http';
import { useTranslation } from 'react-i18next';
import i18n from '@/i18n';

const SYSTEM_USER_EMAIL = (
  import.meta.env.VITE_SYSTEM_USER_EMAIL || 'system@clueark.local'
)
  .trim()
  .toLowerCase();

function canOpenUserWeb(row: Pick<AdminUser, 'role' | 'isActive' | 'email'>): boolean {
  if (row.role === USER_ROLE.Admin) return false;
  if (row.isActive) return true;
  return String(row.email ?? '').trim().toLowerCase() === SYSTEM_USER_EMAIL;
}

function authProvidersLabel(row: Pick<AdminUser, 'hasPassword' | 'hasGoogle' | 'hasPhone'>): string {
  const bits: string[] = [];
  if (row.hasPassword) bits.push(i18n.t('users.page.authPassword'));
  if (row.hasGoogle) bits.push('Google');
  if (row.hasPhone) bits.push(i18n.t('users.page.authPhone'));
  return bits.length ? bits.join(' · ') : '—';
}

export function UsersPage() {
  const { t } = useTranslation();
  const actionRef = useRef<ActionType>();
  const selfId = useAuthStore((s) => s.user?.id);
  const [createOpen, setCreateOpen] = useState(false);
  const [form] = Form.useForm();
  const [creating, setCreating] = useState(false);
  const [detailOpen, setDetailOpen] = useState(false);
  const [detail, setDetail] = useState<AdminUserDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);
  const [resetForm] = Form.useForm();
  const [resetting, setResetting] = useState(false);
  const [roleSaving, setRoleSaving] = useState(false);
  const [impersonatingId, setImpersonatingId] = useState<string | null>(null);

  const openDetail = useCallback(async (id: string) => {
    setDetailOpen(true);
    setDetailLoading(true);
    try {
      const user = await getUser(id);
      setDetail(user);
    } catch (e) {
      message.error(e instanceof ApiError ? e.message : t('users.page.loadFailed'));
      setDetailOpen(false);
    } finally {
      setDetailLoading(false);
    }
  }, []);

  const openAsUser = useCallback(async (userId: string) => {
    setImpersonatingId(userId);
    try {
      const res = await impersonateUser(userId);
      const origin = import.meta.env.VITE_USER_WEB_ORIGIN?.replace(/\/$/, '');
      const url = origin ? `${origin}/impersonate#${res.code}` : res.webUrl;
      const opened = window.open(url, '_blank', 'noopener,noreferrer');
      if (!opened) {
        message.warning(t('users.page.popupBlocked'));
      }
    } catch (e) {
      message.error(e instanceof ApiError ? e.message : t('users.page.openWebFailed'));
    } finally {
      setImpersonatingId(null);
    }
  }, []);

  const reloadDetail = useCallback(async () => {
    if (!detail?.id) return;
    try {
      setDetail(await getUser(detail.id));
    } catch {
      /* ignore */
    }
  }, [detail?.id]);

  const columns: ProColumns<AdminUser>[] = [
    {
      title: t('users.page.colKeyword'),
      dataIndex: 'keyword',
      hideInTable: true,
    },
    {
      title: t('users.page.colRole'),
      dataIndex: 'role',
      hideInTable: true,
      valueType: 'select',
      valueEnum: {
        [USER_ROLE.User]: { text: t('users.page.roleUser') },
        [USER_ROLE.Admin]: { text: t('users.page.roleAdmin') },
      },
    },
    {
      title: t('users.page.colStatus'),
      dataIndex: 'isActive',
      hideInTable: true,
      valueType: 'select',
      valueEnum: {
        true: { text: t('users.page.active') },
        false: { text: t('users.page.inactive') },
      },
    },
    { title: t('users.page.colEmail'), dataIndex: 'email', copyable: true, search: false },
    { title: t('users.page.colPhone'), dataIndex: 'phone', copyable: true, search: false },
    { title: t('users.page.colUsername'), dataIndex: 'username', search: false },
    {
      title: t('users.page.colRole'),
      dataIndex: 'role',
      width: 90,
      search: false,
      render: (_, row) => (
        <Tag color={row.role === USER_ROLE.Admin ? 'blue' : 'default'}>
          {row.role === USER_ROLE.Admin ? t('users.page.roleAdmin') : t('users.page.roleUser')}
        </Tag>
      ),
    },
    {
      title: t('users.page.colStatus'),
      dataIndex: 'isActive',
      width: 80,
      search: false,
      render: (_, row) =>
        row.isActive ? <Tag color="success">{t('users.page.active')}</Tag> : <Tag>{t('users.page.inactive')}</Tag>,
    },
    {
      title: t('users.page.colLocale'),
      dataIndex: 'locale',
      width: 90,
      search: false,
      render: (_, row) => row.locale || '—',
    },
    {
      title: t('users.page.colTimezone'),
      dataIndex: 'timeZone',
      width: 140,
      search: false,
      ellipsis: true,
      render: (_, row) => row.timeZone || '—',
    },
    {
      title: t('users.page.colAuth'),
      search: false,
      width: 120,
      render: (_, row) => authProvidersLabel(row),
    },
    {
      title: t('users.page.colMonitorCount'),
      dataIndex: 'monitorCount',
      width: 80,
      search: false,
      render: (_, row) =>
        typeof row.monitorCount === 'number' ? (
          <Link to={`/monitors?userId=${row.id}`}>{row.monitorCount}</Link>
        ) : (
          '—'
        ),
    },
    {
      title: t('users.page.colDeviceCount'),
      dataIndex: 'deviceCount',
      width: 80,
      search: false,
      render: (_, row) => (typeof row.deviceCount === 'number' ? row.deviceCount : '—'),
    },
    {
      title: t('users.page.colLastSeen'),
      dataIndex: 'lastSeenAt',
      width: 170,
      search: false,
      render: (_, row) => (row.lastSeenAt ? formatDateTime(row.lastSeenAt) : '—'),
    },
    {
      title: t('users.page.colCreatedAt'),
      dataIndex: 'createdAt',
      width: 170,
      search: false,
      render: (_, row) => formatDateTime(row.createdAt),
    },
    {
      title: t('users.page.colActions'),
      valueType: 'option',
      width: 220,
      render: (_, row) => [
        <a key="detail" onClick={() => void openDetail(row.id)}>
          {t('users.page.detail')}
        </a>,
        <Button
          key="toggle"
          type="link"
          size="small"
          disabled={row.id === selfId}
          onClick={async () => {
            try {
              await setUserActive(row.id, !row.isActive);
              message.success(row.isActive ? t('users.page.deactivated') : t('users.page.activated'));
              actionRef.current?.reload();
            } catch (e) {
              message.error(e instanceof ApiError ? e.message : t('users.page.opFailed'));
            }
          }}
        >
          {row.isActive ? t('users.page.disable') : t('users.page.enable')}
        </Button>,
        <Button
          key="open-web"
          type="link"
          size="small"
          loading={impersonatingId === row.id}
          disabled={!canOpenUserWeb(row)}
          onClick={() => void openAsUser(row.id)}
        >
          {t('users.page.openWeb')}
        </Button>,
      ],
    },
  ];

  const pushHealthLabel: Record<AdminUserDevice['pushHealth'], { text: string; color: string }> = {
    ok: { text: t('users.page.pushOk'), color: 'success' },
    muted: { text: t('users.page.pushMuted'), color: 'default' },
    token_invalid: { text: t('users.page.pushTokenInvalid'), color: 'error' },
    disabled: { text: t('users.page.deactivated'), color: 'warning' },
    no_token: { text: t('users.page.pushNoToken'), color: 'warning' },
  };

  const deviceColumns = [
    { title: t('users.page.colPlatform'), dataIndex: 'platform', width: 90 },
    { title: t('users.page.colChannel'), dataIndex: 'channel', width: 100 },
    {
      title: t('users.page.colPushHealth'),
      dataIndex: 'pushHealth',
      width: 120,
      render: (_: unknown, row: AdminUserDevice) => {
        const meta = pushHealthLabel[row.pushHealth] ?? pushHealthLabel.ok;
        return <Tag color={meta.color}>{meta.text}</Tag>;
      },
    },
    {
      title: t('users.page.colDevice'),
      dataIndex: 'enabled',
      width: 80,
      render: (_: unknown, row: AdminUserDevice) =>
        row.enabled ? <Tag color="success">{t('users.page.active')}</Tag> : <Tag>{t('users.page.inactive')}</Tag>,
    },
    {
      title: t('users.page.colNotification'),
      dataIndex: 'notificationEnabled',
      width: 80,
      render: (_: unknown, row: AdminUserDevice) =>
        row.notificationEnabled ? t('users.page.on') : t('users.page.off'),
    },
    {
      title: t('users.page.colVersion'),
      search: false,
      ellipsis: true,
      render: (_: unknown, row: AdminUserDevice) => {
        const bits = [row.appVersion, row.osVersion].filter(Boolean);
        return bits.length ? bits.join(' / ') : '—';
      },
    },
    {
      title: 'Token',
      width: 90,
      render: (_: unknown, row: AdminUserDevice) =>
        row.hasToken ? `****${row.tokenLast4 ?? ''}` : t('users.page.none'),
    },
    {
      title: t('users.page.colInvalidReason'),
      dataIndex: 'lastPushError',
      ellipsis: true,
      width: 160,
      render: (_: unknown, row: AdminUserDevice) => row.lastPushError || '—',
    },
    {
      title: t('users.page.colLastSeen'),
      dataIndex: 'lastSeenAt',
      width: 170,
      render: (_: unknown, row: AdminUserDevice) => formatDateTime(row.lastSeenAt),
    },
  ];

  return (
    <>
      <ProTable<AdminUser>
        headerTitle={t('users.page.headerTitle')}
        actionRef={actionRef}
        rowKey="id"
        columns={columns}
        search={{ labelWidth: 'auto' }}
        toolBarRender={() => [
          <Button key="create" type="primary" onClick={() => setCreateOpen(true)}>
            {t('users.page.createUser')}
          </Button>,
        ]}
        request={async (params) => {
          let isActive: boolean | undefined;
          if (params.isActive === true || params.isActive === 'true') isActive = true;
          else if (params.isActive === false || params.isActive === 'false') isActive = false;
          const res = await listUsers({
            page: params.current ?? 1,
            pageSize: params.pageSize ?? 20,
            search: typeof params.keyword === 'string' ? params.keyword : undefined,
            role: typeof params.role === 'string' ? params.role : undefined,
            isActive,
          });
          return { data: res.items, total: res.total, success: true };
        }}
        pagination={{ defaultPageSize: 20 }}
      />

      <Modal
        title={t('users.page.createUser')}
        open={createOpen}
        confirmLoading={creating}
        onCancel={() => {
          setCreateOpen(false);
          form.resetFields();
        }}
        onOk={() => form.submit()}
      >
        <Form
          form={form}
          layout="vertical"
          initialValues={{ role: USER_ROLE.User }}
          onFinish={async (values) => {
            setCreating(true);
            try {
              await createUser({
                email: values.email,
                password: values.password,
                role: values.role,
                username: values.username?.trim() || undefined,
              });
              message.success(t('users.page.created'));
              setCreateOpen(false);
              form.resetFields();
              actionRef.current?.reload();
            } catch (e) {
              message.error(e instanceof ApiError ? e.message : t('users.page.createFailed'));
            } finally {
              setCreating(false);
            }
          }}
        >
          <Form.Item name="email" label={t('users.page.colEmail')} rules={[{ required: true, type: 'email' }]}>
            <Input />
          </Form.Item>
          <Form.Item name="password" label={t('users.page.password')} rules={[{ required: true, min: 6 }]}>
            <Input.Password />
          </Form.Item>
          <Form.Item name="username" label={t('users.page.colUsername')}>
            <Input />
          </Form.Item>
          <Form.Item name="role" label={t('users.page.colRole')} rules={[{ required: true }]}>
            <Select
              options={[
                { value: USER_ROLE.User, label: t('users.page.roleUser') },
                { value: USER_ROLE.Admin, label: t('users.page.roleAdmin') },
              ]}
            />
          </Form.Item>
        </Form>
      </Modal>

      <Drawer
        title={t('users.page.detailTitle')}
        width={720}
        open={detailOpen}
        onClose={() => {
          setDetailOpen(false);
          setDetail(null);
        }}
        destroyOnClose
      >
        {detailLoading && !detail ? (
          <Typography.Text type="secondary">{t('users.page.loading')}</Typography.Text>
        ) : detail ? (
          <>
            <Descriptions column={1} bordered size="small" style={{ marginBottom: 16 }}>
              <Descriptions.Item label={'ID'}>
                <Typography.Text copyable>{detail.id}</Typography.Text>
              </Descriptions.Item>
              <Descriptions.Item label={t('users.page.colEmail')}>{detail.email || '—'}</Descriptions.Item>
              <Descriptions.Item label={t('users.page.colPhone')}>{detail.phone || '—'}</Descriptions.Item>
              <Descriptions.Item label={t('users.page.colUsername')}>{detail.username}</Descriptions.Item>
              <Descriptions.Item label={t('users.page.colRole')}>
                {detail.role === USER_ROLE.Admin ? t('users.page.roleAdmin') : t('users.page.roleUser')}
              </Descriptions.Item>
              <Descriptions.Item label={t('users.page.colStatus')}>
                {detail.isActive ? t('users.page.active') : t('users.page.inactive')}
              </Descriptions.Item>
              <Descriptions.Item label={t('users.page.colLocale')}>{detail.locale || '—'}</Descriptions.Item>
              <Descriptions.Item label={t('users.page.colTimezone')}>{detail.timeZone || '—'}</Descriptions.Item>
              <Descriptions.Item label={t('users.page.colAuth')}>
                {authProvidersLabel(detail)}
              </Descriptions.Item>
              <Descriptions.Item label={t('users.page.colMonitorCount')}>
                <Link to={`/monitors?userId=${detail.id}`}>{detail.monitorCount ?? 0}</Link>
              </Descriptions.Item>
              <Descriptions.Item label={t('users.page.devicesEnabled')}>
                {detail.deviceCount ?? 0}
              </Descriptions.Item>
              <Descriptions.Item label={t('users.page.colLastSeen')}>
                {detail.lastSeenAt ? formatDateTime(detail.lastSeenAt) : '—'}
              </Descriptions.Item>
              <Descriptions.Item label={t('users.page.colCreatedAt')}>
                {formatDateTime(detail.createdAt)}
              </Descriptions.Item>
              <Descriptions.Item label={t('users.page.colUpdatedAt')}>
                {formatDateTime(detail.updatedAt)}
              </Descriptions.Item>
            </Descriptions>

            <Space wrap style={{ marginBottom: 16 }}>
              <Button
                disabled={detail.id === selfId}
                onClick={async () => {
                  try {
                    await setUserActive(detail.id, !detail.isActive);
                    message.success(detail.isActive ? t('users.page.deactivated') : t('users.page.activated'));
                    actionRef.current?.reload();
                    await reloadDetail();
                  } catch (e) {
                    message.error(e instanceof ApiError ? e.message : t('users.page.opFailed'));
                  }
                }}
              >
                {detail.isActive ? t('users.page.disableAccount') : t('users.page.enableAccount')}
              </Button>
              <Select
                style={{ width: 140 }}
                value={detail.role}
                disabled={detail.id === selfId || roleSaving}
                options={[
                  { value: USER_ROLE.User, label: t('users.page.roleUser') },
                  { value: USER_ROLE.Admin, label: t('users.page.roleAdmin') },
                ]}
                onChange={async (role) => {
                  setRoleSaving(true);
                  try {
                    await setUserRole(detail.id, role);
                    message.success(t('users.page.roleUpdated'));
                    actionRef.current?.reload();
                    await reloadDetail();
                  } catch (e) {
                    message.error(e instanceof ApiError ? e.message : t('users.page.opFailed'));
                  } finally {
                    setRoleSaving(false);
                  }
                }}
              />
              <Button
                onClick={() => {
                  resetForm.resetFields();
                  setResetOpen(true);
                }}
              >
                {t('users.page.resetPassword')}
              </Button>
              <Link to={`/monitors?userId=${detail.id}`}>
                <Button>{t('users.page.viewMonitors')}</Button>
              </Link>
            </Space>

            <Typography.Title level={5}>{t('users.page.colDevice')}</Typography.Title>
            <Table<AdminUserDevice>
              size="small"
              rowKey="id"
              pagination={false}
              dataSource={detail.devices}
              columns={deviceColumns}
              locale={{ emptyText: t('users.page.noDevices') }}
            />
          </>
        ) : null}
      </Drawer>

      <Modal
        title={t('users.page.resetPassword')}
        open={resetOpen}
        confirmLoading={resetting}
        onCancel={() => setResetOpen(false)}
        onOk={() => resetForm.submit()}
      >
        <Form
          form={resetForm}
          layout="vertical"
          onFinish={async (values) => {
            if (!detail) return;
            setResetting(true);
            try {
              await resetUserPassword(detail.id, values.newPassword);
              message.success(t('users.page.passwordReset'));
              setResetOpen(false);
            } catch (e) {
              message.error(e instanceof ApiError ? e.message : t('users.page.resetFailed'));
            } finally {
              setResetting(false);
            }
          }}
        >
          <Form.Item
            name="newPassword"
            label={t('users.page.newPassword')}
            rules={[{ required: true, min: 6, message: t('users.page.min6') }]}
          >
            <Input.Password />
          </Form.Item>
          <Form.Item
            name="confirm"
            label={t('users.page.confirmPassword')}
            dependencies={['newPassword']}
            rules={[
              { required: true, message: t('users.page.reenter') },
              ({ getFieldValue }) => ({
                validator(_, value) {
                  if (!value || getFieldValue('newPassword') === value) return Promise.resolve();
                  return Promise.reject(new Error(t('users.page.mismatch')));
                },
              }),
            ]}
          >
            <Input.Password />
          </Form.Item>
        </Form>
      </Modal>
    </>
  );
}
