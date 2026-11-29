import { useEffect, useRef, useState } from 'react';
import { Alert, Form, InputNumber, Modal, Progress, Switch, Typography, message } from 'antd';
import { reindexSourceProfileEmbeddings } from '@/features/sources/api';
import { ApiError } from '@/shared/api/http';
import { useTranslation } from 'react-i18next';

type FormValues = {
  batchLimit: number;
  enabledOnly: boolean;
};

export function ReindexSourceProfilesModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [form] = Form.useForm<FormValues>();
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState<{
    processed: number;
    skipped: number;
    failed: number;
    batches: number;
  } | null>(null);
  const abortRef = useRef(false);

  useEffect(() => {
    if (!open) return;
    abortRef.current = false;
    setProgress(null);
    form.setFieldsValue({ batchLimit: 40, enabledOnly: true });
  }, [open, form]);

  const handleClose = () => {
    if (running) {
      abortRef.current = true;
      message.info(t('sources.reindexProfiles.stopAfterBatch'));
      return;
    }
    onClose();
  };

  const handleStart = async () => {
    const values = await form.validateFields();
    abortRef.current = false;
    setRunning(true);
    let afterId: string | undefined;
    let processed = 0;
    let skipped = 0;
    let failed = 0;
    let batches = 0;
    setProgress({ processed: 0, skipped: 0, failed: 0, batches: 0 });

    try {
      for (;;) {
        if (abortRef.current) break;
        const res = await reindexSourceProfileEmbeddings({
          afterId,
          batchLimit: values.batchLimit,
          enabledOnly: values.enabledOnly,
        });
        batches += 1;
        processed += res.processed;
        skipped += res.skipped;
        failed += res.failed;
        setProgress({ processed, skipped, failed, batches });
        if (!res.hasMore || !res.nextAfterId) break;
        afterId = res.nextAfterId;
      }

      if (abortRef.current) {
        message.warning(
          t('sources.reindexProfiles.stopped', { processed, skipped, failed, batches }),
        );
      } else {
        message.success(
          t('sources.reindexProfiles.done', { processed, skipped, failed, batches }),
        );
        onClose();
      }
    } catch (e) {
      message.error(e instanceof ApiError ? e.message : t('sources.reindexProfiles.failed'));
    } finally {
      setRunning(false);
    }
  };

  return (
    <Modal
      title={t('sources.reindexProfiles.title')}
      open={open}
      onCancel={handleClose}
      onOk={() => void handleStart()}
      confirmLoading={running}
      okText={running ? t('sources.reindexProfiles.running') : t('sources.reindexProfiles.start')}
      okButtonProps={{ disabled: running }}
      cancelText={running ? t('sources.reindexProfiles.stopClose') : t('common.cancel')}
      destroyOnClose
      width={560}
    >
      <Alert
        type="info"
        showIcon
        style={{ marginBottom: 16 }}
        message={t('sources.reindexProfiles.alertMessage')}
        description={
          <Typography.Paragraph style={{ marginBottom: 0 }} type="secondary">
            {t('sources.reindexProfiles.alertDesc')}
          </Typography.Paragraph>
        }
      />
      <Form form={form} layout="vertical" requiredMark={false} disabled={running}>
        <Form.Item
          name="enabledOnly"
          label={t('sources.reindexProfiles.enabledOnly')}
          valuePropName="checked"
          extra={t('sources.reindexProfiles.enabledOnlyExtra')}
        >
          <Switch checkedChildren={t('sources.reindexProfiles.yes')} unCheckedChildren={t('sources.reindexProfiles.no')} />
        </Form.Item>
        <Form.Item
          name="batchLimit"
          label={t('sources.reindexProfiles.batchLimit')}
          extra={t('sources.reindexProfiles.batchLimitExtra')}
          rules={[{ required: true, message: t('sources.reindexProfiles.needBatch') }]}
        >
          <InputNumber min={1} max={100} style={{ width: '100%' }} />
        </Form.Item>
      </Form>
      {progress ? (
        <div style={{ marginTop: 8 }}>
          <Progress
            percent={running ? undefined : 100}
            status={running ? 'active' : progress.failed > 0 ? 'exception' : 'success'}
            showInfo={false}
          />
          <Typography.Text type="secondary">
            {t('sources.reindexProfiles.progress', {
              batches: progress.batches,
              processed: progress.processed,
              skipped: progress.skipped,
              failed: progress.failed,
            })}
          </Typography.Text>
        </div>
      ) : null}
    </Modal>
  );
}
