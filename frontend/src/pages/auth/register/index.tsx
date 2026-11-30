import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import i18n from '@/i18n';
import { normalizeLocale, setPublicLangOverride } from '@/lib/localeStorage';
import { publicHomePath } from '@/lib/publicLocalePath';
import { publicRegisterPath } from '../utils';

/** 旧 /register 全页入口：改走官网弹层，避免登录弹层与注册全页两套体验 */
export function RegisterPage() {
  const navigate = useNavigate();

  useEffect(() => {
    const locale = normalizeLocale(i18n.language);
    if (locale === 'zh-CN') setPublicLangOverride('zh-CN');
    navigate(publicRegisterPath(publicHomePath(locale)), { replace: true });
  }, [navigate]);

  return null;
}
