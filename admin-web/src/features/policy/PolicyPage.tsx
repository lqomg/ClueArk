import { useEffect, useState } from 'react';
import {
  ProForm,
  ProFormDigit,
  ProFormText,
} from '@ant-design/pro-components';
import { Button, Card, Divider, Form, Modal, Tabs, message } from 'antd';
import { useTranslation } from 'react-i18next';
import { CronPresetField } from '@/features/policy/CronPresetField';
import { PolicyFieldLabel } from '@/features/policy/PolicyFieldLabel';
import { getReconcileCronPresets, matchCronPreset } from '@/features/policy/cron-presets';
import { getSystemSettings, patchSystemSettings } from '@/features/policy/api';
import type { PlatformSettings } from '@/shared/types';
import { ApiError } from '@/shared/api/http';

type WorkerCronsForm = PlatformSettings['worker']['crons'] & {
  _reconcilePreset: string;
};

type PolicyFormValues = PlatformSettings & {
  worker: Omit<PlatformSettings['worker'], 'crons'> & {
    crons: WorkerCronsForm;
  };
};

function toFormValues(settings: PlatformSettings): PolicyFormValues {
  const crons = settings.worker.crons;
  const presets = getReconcileCronPresets();
  return {
    ...settings,
    worker: {
      ...settings.worker,
      crons: {
        ...crons,
        _reconcilePreset: matchCronPreset(crons.reconcile, presets),
      },
    },
  };
}

function stripWorkerCrons(
  crons: WorkerCronsForm | undefined,
  fallback: WorkerCronsForm,
): PlatformSettings['worker']['crons'] {
  const { _reconcilePreset: _r, ...rest } = crons ?? fallback;
  return rest;
}

function toPatchPayload(
  values: Partial<PolicyFormValues>,
  fallback: PolicyFormValues,
): PlatformSettings {
  const workerCronsFallback = fallback.worker.crons;
  const workerCronsInput = values.worker?.crons ?? workerCronsFallback;
  return {
    cluster: { ...fallback.cluster, ...(values.cluster ?? {}) },
    monitor: { ...fallback.monitor, ...(values.monitor ?? {}) },
    sourcePoll: { ...fallback.sourcePoll, ...(values.sourcePoll ?? {}) },
    app: { ...fallback.app, ...(values.app ?? {}) },
    worker: {
      ...fallback.worker,
      ...(values.worker ?? {}),
      queues: { ...fallback.worker.queues, ...(values.worker?.queues ?? {}) },
      ticks: { ...fallback.worker.ticks, ...(values.worker?.ticks ?? {}) },
      crons: stripWorkerCrons(workerCronsInput, workerCronsFallback),
    },
  };
}

export function PolicyPage() {
  const { t, i18n } = useTranslation();
  const [form] = Form.useForm<PolicyFormValues>();
  const [initial, setInitial] = useState<PolicyFormValues | null>(null);
  const [version, setVersion] = useState(0);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const reconcilePresets = getReconcileCronPresets();
  void i18n.language;

  useEffect(() => {
    getSystemSettings()
      .then((res) => {
        const formValues = toFormValues(res.settings);
        setInitial(formValues);
        setVersion(res.version);
        form.setFieldsValue(formValues);
      })
      .catch((e) => message.error(e instanceof ApiError ? e.message : t('common.loadFailed')))
      .finally(() => setLoading(false));
  }, [form, t]);

  async function handleSave() {
    if (!initial) return false;
    return new Promise<boolean>((resolve, reject) => {
      Modal.confirm({
        title: t('policy.saveConfirmTitle'),
        onOk: async () => {
          setSaving(true);
          try {
            const allValues = form.getFieldsValue(true) as Partial<PolicyFormValues>;
            const next = await patchSystemSettings(toPatchPayload(allValues, initial));
            const formValues = toFormValues(next.settings);
            setInitial(formValues);
            setVersion(next.version);
            form.setFieldsValue(formValues);
            message.success(t('common.success'));
            resolve(true);
          } catch (e) {
            message.error(e instanceof ApiError ? e.message : t('common.saveFailed'));
            reject(e);
          } finally {
            setSaving(false);
          }
        },
        onCancel: () => resolve(false),
      });
    });
  }

  return (
    <Card
      title={t('policy.title')}
      loading={loading}
      extra={
        initial ? (
          <div className="flex items-center gap-3">
            <span className="text-xs text-neutral-500">
              {t('common.configVersion', { version })}
            </span>
            <Button type="primary" loading={saving} onClick={() => form.submit()}>
              {t('common.save')}
            </Button>
          </div>
        ) : null
      }
    >
      {initial ? (
        <ProForm<PolicyFormValues>
          form={form}
          initialValues={initial}
          submitter={false}
          onFinish={handleSave}
        >
          <Tabs
            destroyInactiveTabPane={false}
            items={[
              {
                key: 'cluster',
                label: t('policy.tabCluster'),
                children: (
                  <>
                    <ProFormDigit
                      name={['cluster', 'lookbackDays']}
                      label={<PolicyFieldLabel labelKey="policy.lookbackDays" />}
                      min={1}
                      max={30}
                      fieldProps={{ precision: 0 }}
                      rules={[{ required: true }]}
                    />
                    <ProFormDigit
                      name={['cluster', 'maxPairHours']}
                      label={<PolicyFieldLabel labelKey="policy.maxPairHours" />}
                      min={1}
                      max={168}
                      fieldProps={{ precision: 0 }}
                      rules={[{ required: true }]}
                    />
                    <ProFormDigit
                      name={['cluster', 'simTitle']}
                      label={<PolicyFieldLabel labelKey="policy.simTitle" />}
                      min={0.5}
                      max={0.999}
                      fieldProps={{ step: 0.01 }}
                      rules={[{ required: true }]}
                    />
                    <ProFormDigit
                      name={['cluster', 'candidateCap']}
                      label={<PolicyFieldLabel labelKey="policy.candidateCap" />}
                      min={50}
                      max={2000}
                      fieldProps={{ precision: 0 }}
                      rules={[{ required: true }]}
                    />
                  </>
                ),
              },
              {
                key: 'monitor',
                label: t('policy.tabMonitor'),
                children: (
                  <>
                    <ProFormDigit
                      name={['monitor', 'defaultRecentHours']}
                      label={<PolicyFieldLabel labelKey="policy.defaultRecentHours" />}
                      min={1}
                      max={2160}
                      fieldProps={{ precision: 0 }}
                    />
                    <ProFormDigit
                      name={['monitor', 'timelineCandidateCap']}
                      label={<PolicyFieldLabel labelKey="policy.timelineCandidateCap" />}
                      min={100}
                      max={20000}
                      fieldProps={{ precision: 0 }}
                    />
                    <ProFormDigit
                      name={['monitor', 'backfillHours']}
                      label={<PolicyFieldLabel labelKey="policy.backfillHours" />}
                      min={1}
                      max={2160}
                      fieldProps={{ precision: 0 }}
                    />
                    <ProFormDigit
                      name={['monitor', 'defaultMinCosine']}
                      label={<PolicyFieldLabel labelKey="policy.defaultMinCosine" />}
                      min={0}
                      max={1}
                      fieldProps={{ step: 0.01 }}
                    />
                  </>
                ),
              },
              {
                key: 'sourcePoll',
                label: t('policy.tabSourcePoll'),
                children: (
                  <>
                    <p className="mb-4 text-xs leading-relaxed text-neutral-500">
                      {t('policy.sourcePollIntro')}
                    </p>
                    <ProFormDigit
                      name={['sourcePoll', 'defaultSec']}
                      label={<PolicyFieldLabel labelKey="policy.sourcePollDefaultSec" />}
                      extra={t('policy.sourcePollDefaultExtra')}
                      min={60}
                      max={86400}
                      fieldProps={{ precision: 0 }}
                    />
                    <ProFormDigit
                      name={['sourcePoll', 'unmonitoredDefaultSec']}
                      label={
                        <PolicyFieldLabel labelKey="policy.sourcePollUnmonitoredDefaultSec" />
                      }
                      extra={t('policy.sourcePollUnmonitoredExtra')}
                      min={60}
                      max={86400}
                      fieldProps={{ precision: 0 }}
                    />
                  </>
                ),
              },
              {
                key: 'worker',
                label: t('policy.tabWorker'),
                children: (
                  <>
                    <div className="mb-2 text-sm font-medium text-neutral-700">{t('policy.workerTicksHeading')}</div>
                    <ProFormDigit
                      name={['worker', 'ticks', 'sourcePollSec']}
                      label={<PolicyFieldLabel labelKey="policy.sourcePollTickSec" />}
                      min={5}
                      max={300}
                      fieldProps={{ precision: 0 }}
                    />
                    <ProFormDigit
                      name={['worker', 'ticks', 'crawlSocialSec']}
                      label={<PolicyFieldLabel labelKey="policy.crawlSocialTickSec" />}
                      min={5}
                      max={300}
                      fieldProps={{ precision: 0 }}
                    />
                    <Divider />
                    <div className="mb-2 text-sm font-medium text-neutral-700">{t('policy.workerCronHeading')}</div>
                    <CronPresetField
                      form={form}
                      presetName={['worker', 'crons', '_reconcilePreset']}
                      cronName={['worker', 'crons', 'reconcile']}
                      labelKey="policy.reconcileCron"
                      presets={reconcilePresets}
                      customExtraKey="policy.cronCustomReconcileHint"
                    />
                    <Divider />
                    <div className="mb-2 text-sm font-medium text-neutral-700">{t('policy.workerQueuesHeading')}</div>
                    <ProFormDigit
                      name={['worker', 'queues', 'ingest']}
                      label={<PolicyFieldLabel labelKey="policy.queueIngest" />}
                      extra={t('policy.queueIngestExtra')}
                      min={1}
                      max={20}
                      fieldProps={{ precision: 0 }}
                    />
                    <ProFormDigit
                      name={['worker', 'queues', 'pipeline']}
                      label={<PolicyFieldLabel labelKey="policy.queuePipeline" />}
                      min={1}
                      max={20}
                      fieldProps={{ precision: 0 }}
                    />
                    <ProFormDigit
                      name={['worker', 'queues', 'intel']}
                      label={<PolicyFieldLabel labelKey="policy.queueIntel" />}
                      extra={t('policy.queueIntelExtra')}
                      min={1}
                      max={20}
                      fieldProps={{ precision: 0 }}
                    />
                    <ProFormDigit
                      name={['worker', 'queues', 'localize']}
                      label={<PolicyFieldLabel labelKey="policy.queueLocalize" />}
                      extra={t('policy.queueLocalizeExtra')}
                      min={1}
                      max={5}
                      fieldProps={{ precision: 0 }}
                    />
                    <ProFormDigit
                      name={['worker', 'queues', 'push']}
                      label={<PolicyFieldLabel labelKey="policy.queuePush" />}
                      min={1}
                      max={20}
                      fieldProps={{ precision: 0 }}
                    />
                    <ProFormDigit
                      name={['worker', 'queues', 'crawl']}
                      label={<PolicyFieldLabel labelKey="policy.queueCrawl" />}
                      extra={t('policy.queueCrawlExtra')}
                      min={1}
                      max={10}
                      fieldProps={{ precision: 0 }}
                    />
                  </>
                ),
              },
              {
                key: 'app',
                label: t('policy.tabApp'),
                children: (
                  <>
                    <ProFormText
                      name={['app', 'defaultTimezone']}
                      label={<PolicyFieldLabel labelKey="policy.defaultTimezone" />}
                    />
                    <ProFormText
                      name={['app', 'defaultLocale']}
                      label={<PolicyFieldLabel labelKey="policy.defaultLocale" />}
                    />
                  </>
                ),
              },
            ]}
          />
        </ProForm>
      ) : null}
    </Card>
  );
}
