import { GlobalOutlined, LogoutOutlined } from '@ant-design/icons';
import { ProLayout } from '@ant-design/pro-components';
import { Dropdown, Space } from 'antd';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuthStore } from '@/features/auth/authStore';
import { changeAdminLanguage } from '@/i18n';
import {
  ADMIN_LOCALE_OPTIONS,
  type AdminSupportedLocale,
} from '@/i18n/localeStorage';

const BRAND_ICON = '/clueark-icon.svg';

export function AdminLayout() {
  const { t, i18n } = useTranslation();
  const location = useLocation();
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const clear = useAuthStore((s) => s.clear);

  const currentLocale =
    ADMIN_LOCALE_OPTIONS.find((o) => o.value === i18n.language)?.value ??
    (i18n.language?.startsWith('zh') ? 'zh-CN' : 'en');
  const currentLocaleLabel =
    ADMIN_LOCALE_OPTIONS.find((o) => o.value === currentLocale)?.label ?? 'English';

  const menuItems = [
    { path: '/users', name: t('nav.users') },
    { path: '/monitors', name: t('nav.monitors') },
    { path: '/official-monitors', name: t('nav.officialMonitors') },
    { path: '/sources', name: t('nav.sources') },
    { path: '/feed-items', name: t('nav.feedItems') },
    { path: '/llm-call-logs', name: t('nav.llmCallLogs') },
    { path: '/policy', name: t('nav.policy') },
    { path: '/jobs', name: t('nav.jobs') },
    { path: '/notifications', name: t('nav.notifications') },
  ];

  function logout() {
    clear();
    navigate('/login', { replace: true });
  }

  return (
    <ProLayout
      title={t('app.title')}
      logo={
        <img
          src={BRAND_ICON}
          alt=""
          width={28}
          height={28}
          style={{ display: 'block', borderRadius: 6 }}
        />
      }
      layout="mix"
      fixSiderbar
      location={{ pathname: location.pathname }}
      route={{
        path: '/',
        routes: menuItems.map((m) => ({ path: m.path, name: m.name })),
      }}
      menuItemRender={(item, dom) => (
        <span
          onClick={() => {
            if (item.path) navigate(item.path);
          }}
        >
          {dom}
        </span>
      )}
      actionsRender={() => [
        <Dropdown
          key="lang"
          menu={{
            selectable: true,
            selectedKeys: [currentLocale],
            items: ADMIN_LOCALE_OPTIONS.map((o) => ({
              key: o.value,
              label: o.label,
              onClick: () => changeAdminLanguage(o.value as AdminSupportedLocale),
            })),
          }}
        >
          <Space
            size={6}
            style={{
              cursor: 'pointer',
              padding: '4px 8px',
              lineHeight: '22px',
              whiteSpace: 'nowrap',
              userSelect: 'none',
            }}
            aria-label={t('app.language')}
          >
            <GlobalOutlined />
            <span>{currentLocaleLabel}</span>
          </Space>
        </Dropdown>,
      ]}
      avatarProps={{
        title: user?.email ?? 'Admin',
        render: (_, dom) => (
          <Dropdown
            menu={{
              items: [
                {
                  key: 'logout',
                  icon: <LogoutOutlined />,
                  label: t('nav.logout'),
                  onClick: logout,
                },
              ],
            }}
          >
            {dom}
          </Dropdown>
        ),
      }}
      contentStyle={{ padding: 24, minHeight: 'calc(100vh - 56px)' }}
    >
      <Outlet />
    </ProLayout>
  );
}
