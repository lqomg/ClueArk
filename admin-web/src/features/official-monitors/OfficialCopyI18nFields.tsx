import { Button, Space } from 'antd';
import { ProFormText, ProFormTextArea } from '@ant-design/pro-components';
import { useTranslation } from 'react-i18next';

const LOCALES = [
  { key: 'zh-CN', label: '简体中文', required: false },
  { key: 'en', label: 'English', required: false },
  { key: 'ja', label: '日本語', required: false },
  { key: 'ko', label: '한국어', required: false },
] as const;

export type OfficialCopyI18nFormValues = {
  titleI18n: Record<string, string>;
  descriptionI18n: Record<string, string>;
};

export function OfficialCopyI18nFields({
  translating,
  onAutoTranslate,
}: {
  translating?: boolean;
  onAutoTranslate?: () => void;
}) {
  const { t } = useTranslation();
  return (
    <>
      {onAutoTranslate ? (
        <Space style={{ marginBottom: 12 }}>
          <Button loading={translating} onClick={onAutoTranslate}>
            {t('officialMonitors.copy.autoTranslate')}
          </Button>
          <span style={{ color: 'rgba(0,0,0,0.45)', fontSize: 12 }}>
            {t('officialMonitors.copy.autoTranslateHint')}
          </span>
        </Space>
      ) : null}
      {LOCALES.map((loc) => (
        <div key={loc.key} style={{ marginBottom: 8 }}>
          <ProFormText
            name={['titleI18n', loc.key]}
            label={t('officialMonitors.copy.titleLabel', { locale: loc.label })}
            rules={
              loc.required
                ? [{ required: true, message: t('officialMonitors.copy.titleRequired', { locale: loc.label }) }]
                : undefined
            }
            fieldProps={{ maxLength: 200 }}
          />
          <ProFormTextArea
            name={['descriptionI18n', loc.key]}
            label={t('officialMonitors.copy.descriptionLabel', { locale: loc.label })}
            rules={
              loc.required
                ? [{ required: true, message: t('officialMonitors.copy.descriptionRequired', { locale: loc.label }) }]
                : undefined
            }
            fieldProps={{ rows: 3, maxLength: 4000, showCount: true }}
          />
        </div>
      ))}
    </>
  );
}

const EMPTY_COPY_I18N: Record<string, string> = {
  en: '',
  'zh-CN': '',
  ja: '',
  ko: '',
};

/** Clear all four locale slots before preview write to avoid stale English on missing fields */
export function applyOfficialCopyI18nPreview(
  preview: OfficialCopyI18nFormValues,
): OfficialCopyI18nFormValues {
  return {
    titleI18n: { ...EMPTY_COPY_I18N, ...(preview.titleI18n ?? {}) },
    descriptionI18n: { ...EMPTY_COPY_I18N, ...(preview.descriptionI18n ?? {}) },
  };
}

/** Simple client prefill: mostly Latin → en, otherwise zh-CN */
export function seedOfficialCopyI18nClient(
  title: string,
  description: string,
): OfficialCopyI18nFormValues {
  const sample = `${title}\n${description}`;
  const latin = (sample.match(/[A-Za-z]/g) ?? []).length;
  const cjk = (sample.match(/[\u4e00-\u9fff]/g) ?? []).length;
  const locale = latin >= cjk && latin > 0 ? 'en' : 'zh-CN';
  const titleI18n: Record<string, string> = {};
  const descriptionI18n: Record<string, string> = {};
  if (title.trim()) titleI18n[locale] = title.trim().slice(0, 200);
  if (description.trim()) descriptionI18n[locale] = description.trim().slice(0, 4000);
  return { titleI18n, descriptionI18n };
}
