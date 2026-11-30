import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import i18n from '@/i18n';
import { normalizeLocale, setPublicLangOverride } from '@/lib/localeStorage';
import { publicHomePath } from '@/lib/publicLocalePath';
import { publicRegisterPath } from '../utils';

/** Legacy /register page: redirect to marketing site dialog; avoid dual login/register UX */
export function RegisterPage() {
  const navigate = useNavigate();

  useEffect(() => {
    const locale = normalizeLocale(i18n.language);
    if (locale === 'zh-CN') setPublicLangOverride('zh-CN');
    navigate(publicRegisterPath(publicHomePath(locale)), { replace: true });
  }, [navigate]);

  return null;
}
