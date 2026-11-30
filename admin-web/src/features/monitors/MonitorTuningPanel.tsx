import { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Button,
  Card,
  Descriptions,
  Form,
  Input,
  Select,
  Space,
  Tag,
  Typography,
  message,
} from 'antd';
import {
  getMonitorTuning,
  patchMonitorTuning,
  rebuildMonitorVector,
} from '@/features/monitors/api';
import { ApiError } from '@/shared/api/http';
import type { AdminMonitorDetail, AdminMonitorTuningProfile } from '@/shared/types';
import { formatDateTime } from '@/shared/utils';
import { useTranslation } from 'react-i18next';
import i18n from '@/i18n';

type TuningFormValues = {
  extraEntities: string[];
  extraKeywords: string[];
  vectorAddendum: string;
};

const emptyValues: TuningFormValues = {
  extraEntities: [],
  extraKeywords: [],
  vectorAddendum: '',
};

function toFormValues(profile: AdminMonitorTuningProfile | null): TuningFormValues {
  if (!profile) return emptyValues;
  return {
    extraEntities: profile.extraEntities,
    extraKeywords: profile.extraKeywords,
    vectorAddendum: profile.vectorAddendum,
  };
}

function normalizeTags(values: unknown): string[] {
  if (!Array.isArray(values)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const value of values) {
    const text = String(value ?? '').trim();
    if (!text) continue;
    const key = text.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(text);
  }
  return out.slice(0, 30);
}

function normalizeValues(values: TuningFormValues): TuningFormValues {
  return {
    extraEntities: normalizeTags(values.extraEntities),
    extraKeywords: normalizeTags(values.extraKeywords),
    vectorAddendum: values.vectorAddendum?.trim() ?? '',
  };
}

function sameValues(a: TuningFormValues, b: TuningFormValues): boolean {
  return JSON.stringify(normalizeValues(a)) === JSON.stringify(normalizeValues(b));
}

function jobMessage(res: { jobId: string; skipped: boolean }): string {
  return res.skipped ? i18n.t('monitors.tuning.jobExists', { jobId: res.jobId }) : i18n.t('monitors.tuning.jobEnqueued', { jobId: res.jobId });
}

export function MonitorTuningPanel({ monitor }: { monitor: AdminMonitorDetail }) {
  const { t } = useTranslation();
  const [form] = Form.useForm<TuningFormValues>();
  const [profile, setProfile] = useState<AdminMonitorTuningProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [rebuilding, setRebuilding] = useState(false);
  const [values, setValues] = useState<TuningFormValues>(emptyValues);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    getMonitorTuning(monitor.id)
      .then((next) => {
        if (!alive) return;
        setProfile(next);
        const nextValues = toFormValues(next);
        setValues(nextValues);
        form.setFieldsValue(nextValues);
      })
      .catch((e) => {
        message.error(e instanceof ApiError ? e.message : t('monitors.tuning.loadFailed'));
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [form, monitor.id]);

  const savedValues = useMemo(() => toFormValues(profile), [profile]);
  const dirty = !sameValues(values, savedValues);
  const hasVectorTuning =
    values.extraEntities.length > 0 ||
    values.extraKeywords.length > 0 ||
    values.vectorAddendum.trim().length > 0;

  async function save() {
    const formValues = normalizeValues(await form.validateFields());
    setSaving(true);
    try {
      const next = await patchMonitorTuning(monitor.id, formValues);
      setProfile(next);
      const nextValues = toFormValues(next);
      setValues(nextValues);
      form.setFieldsValue(nextValues);
      message.success(t('monitors.tuning.saved'));
    } catch (e) {
      message.error(e instanceof ApiError ? e.message : t('monitors.tuning.saveFailed'));
    } finally {
      setSaving(false);
    }
  }

  async function runRebuildVector() {
    setRebuilding(true);
    try {
      const res = await rebuildMonitorVector(monitor.id);
      message.success(jobMessage(res));
    } catch (e) {
      message.error(e instanceof ApiError ? e.message : t('monitors.tuning.rebuildFailed'));
    } finally {
      setRebuilding(false);
    }
  }

  return (
    <Space direction="vertical" size={16} style={{ width: '100%' }}>
      <Card
        title={t('monitors.tuning.title')}
        loading={loading}
        extra={
          <Space wrap>
            <Button disabled={!dirty || saving} loading={saving} type="primary" onClick={() => void save()}>
              {t('monitors.tuning.save')}
            </Button>
            <Button
              disabled={dirty || !hasVectorTuning || rebuilding}
              loading={rebuilding}
              onClick={() => void runRebuildVector()}
            >
              {t('monitors.tuning.rebuild')}
            </Button>
          </Space>
        }
      >
        <Descriptions column={1} size="small" bordered style={{ marginBottom: 16 }}>
          <Descriptions.Item label={t('monitors.tuning.monitorId')}>{monitor.id}</Descriptions.Item>
          <Descriptions.Item label={t('monitors.tuning.version')}>
            <Tag>{profile?.version ?? 0}</Tag>
          </Descriptions.Item>
          <Descriptions.Item label={t('monitors.tuning.updatedAt')}>{formatDateTime(profile?.updatedAt)}</Descriptions.Item>
          <Descriptions.Item label={t('monitors.tuning.updatedBy')}>{profile?.updatedBy || '-'}</Descriptions.Item>
        </Descriptions>

        {dirty ? (
          <Alert
            showIcon
            type="warning"
            message={t('monitors.tuning.unsaved')}
            style={{ marginBottom: 16 }}
          />
        ) : null}

        <Form<TuningFormValues>
          form={form}
          layout="vertical"
          initialValues={emptyValues}
          onValuesChange={(_, allValues) => setValues(normalizeValues(allValues as TuningFormValues))}
        >
          <Card size="small" title={t('monitors.tuning.vectorRecall')}>
            <Typography.Paragraph type="secondary" style={{ marginTop: 0 }}>
              {t('monitors.tuning.vectorHint')}
            </Typography.Paragraph>
            <Form.Item name="extraEntities" label={t('monitors.tuning.extraEntities')}>
              <Select
                mode="tags"
                tokenSeparators={[',', '，', '、', '\n']}
                maxTagCount="responsive"
                placeholder={t('monitors.tuning.entitiesPlaceholder')}
                options={[]}
              />
            </Form.Item>
            <Form.Item name="extraKeywords" label={t('monitors.tuning.extraKeywords')}>
              <Select
                mode="tags"
                tokenSeparators={[',', '，', '、', '\n']}
                maxTagCount="responsive"
                placeholder={t('monitors.tuning.keywordsPlaceholder')}
                options={[]}
              />
            </Form.Item>
            <Form.Item name="vectorAddendum" label={t('monitors.tuning.vectorAddendum')} style={{ marginBottom: 0 }}>
              <Input.TextArea
                rows={4}
                maxLength={2000}
                showCount
                placeholder={t('monitors.tuning.addendumPlaceholder')}
              />
            </Form.Item>
          </Card>
        </Form>
      </Card>
    </Space>
  );
}
