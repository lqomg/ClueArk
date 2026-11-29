import { ProFormDependency, ProFormSelect, ProFormText } from '@ant-design/pro-components';
import type { FormInstance } from 'antd';
import { useTranslation } from 'react-i18next';
import { CRON_PRESET_CUSTOM } from '@/features/policy/cron-presets';
import { PolicyFieldLabel } from '@/features/policy/PolicyFieldLabel';
import { getCronCustomExtra } from '@/shared/constants/policy-labels';

type PresetOption = {
  value: string;
  label: string;
};

type Props = {
  form: FormInstance;
  presetName: string | number | (string | number)[];
  cronName: string | number | (string | number)[];
  labelKey: string;
  presets: readonly PresetOption[];
  customExtraKey: string;
};

function readNestedValue(obj: unknown, path: (string | number)[]): unknown {
  let cur: unknown = obj;
  for (const key of path) {
    if (cur == null || typeof cur !== 'object') return undefined;
    cur = (cur as Record<string | number, unknown>)[key];
  }
  return cur;
}

export function CronPresetField({
  form,
  presetName,
  cronName,
  labelKey,
  presets,
  customExtraKey,
}: Props) {
  const { t, i18n } = useTranslation();
  const presetPath = Array.isArray(presetName) ? presetName : [presetName];
  const customExtra = getCronCustomExtra()[customExtraKey] ?? '';
  void i18n.language;

  return (
    <>
      <ProFormSelect
        name={presetName}
        label={<PolicyFieldLabel labelKey={labelKey} />}
        options={presets.map((p) => ({ value: p.value, label: p.label }))}
        rules={[{ required: true }]}
        fieldProps={{
          onChange: (value: string) => {
            if (value !== CRON_PRESET_CUSTOM) {
              form.setFieldValue(cronName, value);
            }
          },
        }}
      />
      <ProFormDependency name={presetName}>
        {(dep) => {
          const preset = readNestedValue(dep, presetPath);
          if (preset !== CRON_PRESET_CUSTOM) return null;
          return (
            <ProFormText
              name={cronName}
              label={<PolicyFieldLabel labelKey="policy.cronCustomExpr" />}
              extra={customExtra}
              rules={[{ required: true, message: t('policy.cronRequired') }]}
              placeholder="0 15 * * *"
            />
          );
        }}
      </ProFormDependency>
    </>
  );
}
