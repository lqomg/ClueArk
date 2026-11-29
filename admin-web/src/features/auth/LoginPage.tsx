import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Alert, Button, Card, Dropdown, Form, Input, Space, Typography } from 'antd';
import { GlobalOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import { adminLogin } from '@/features/auth/api';
import { useAuthStore } from '@/features/auth/authStore';
import { changeAdminLanguage } from '@/i18n';
import {
  ADMIN_LOCALE_OPTIONS,
  type AdminSupportedLocale,
} from '@/i18n/localeStorage';
import { ApiError } from '@/shared/api/http';

const BRAND_ICON = '/clueark-icon.svg';

export function LoginPage() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const setSession = useAuthStore((s) => s.setSession);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const currentLocale =
    ADMIN_LOCALE_OPTIONS.find((o) => o.value === i18n.language)?.value ??
    (i18n.language?.startsWith('zh') ? 'zh-CN' : 'en');
  const currentLocaleLabel =
    ADMIN_LOCALE_OPTIONS.find((o) => o.value === currentLocale)?.label ?? 'English';

  async function onFinish(values: { account: string; password: string }) {
    setLoading(true);
    setError(null);
    try {
      const res = await adminLogin(values.account.trim(), values.password);
      setSession(res.access_token, res.user);
      const from = (location.state as { from?: string } | null)?.from || '/users';
      navigate(from, { replace: true });
    } catch (e) {
      setError(e instanceof ApiError ? e.message : t('login.failed'));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div
      style={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: 'linear-gradient(135deg, #f0f5ff 0%, #fafafa 100%)',
        padding: 24,
      }}
    >
      <Card style={{ width: 400, maxWidth: '100%' }} bordered={false}>
        <Space style={{ width: '100%', justifyContent: 'space-between', marginBottom: 16 }}>
          <img
            src={BRAND_ICON}
            alt=""
            width={36}
            height={36}
            style={{ display: 'block', borderRadius: 8 }}
          />
          <Dropdown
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
            <Space size={6} style={{ cursor: 'pointer', userSelect: 'none' }} aria-label={t('app.language')}>
              <GlobalOutlined />
              <span>{currentLocaleLabel}</span>
            </Space>
          </Dropdown>
        </Space>
        <Typography.Title level={3} style={{ marginTop: 0, marginBottom: 8 }}>
          {t('app.loginTitle')}
        </Typography.Title>
        <Typography.Paragraph type="secondary" style={{ marginBottom: 24 }}>
          {t('app.loginSubtitle')}
        </Typography.Paragraph>
        {error ? <Alert type="error" message={error} showIcon style={{ marginBottom: 16 }} /> : null}
        <Form layout="vertical" onFinish={onFinish} requiredMark={false}>
          <Form.Item
            name="account"
            label={t('login.account')}
            rules={[{ required: true, message: t('login.accountRequired') }]}
          >
            <Input autoComplete="username" placeholder={t('login.accountPlaceholder')} />
          </Form.Item>
          <Form.Item
            name="password"
            label={t('login.password')}
            rules={[{ required: true, message: t('login.passwordRequired') }]}
          >
            <Input.Password
              autoComplete="current-password"
              placeholder={t('login.passwordPlaceholder')}
            />
          </Form.Item>
          <Button type="primary" htmlType="submit" block loading={loading}>
            {t('login.submit')}
          </Button>
        </Form>
      </Card>
    </div>
  );
}
