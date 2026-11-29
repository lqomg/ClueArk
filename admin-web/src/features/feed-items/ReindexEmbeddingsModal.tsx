import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Alert, DatePicker, Form, InputNumber, Modal, Typography, message } from 'antd';
import type { Dayjs } from 'dayjs';
import dayjs from 'dayjs';
import { reindexFeedEmbeddings } from '@/features/feed-items/api';
import { ApiError } from '@/shared/api/http';
import { useTranslation } from 'react-i18next';

type FormValues = {
  publishedAfter: Dayjs;
  publishedBefore?: Dayjs | null;
  batchLimit: number;
};

const DEFAULT_AFTER = dayjs('2000-01-01T00:00:00.000Z');

export function ReindexEmbeddingsModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [form] = Form.useForm<FormValues>();
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    form.setFieldsValue({
      publishedAfter: DEFAULT_AFTER,
      publishedBefore: null,
      batchLimit: 200,
    });
  }, [open, form]);

  const handleOk = async () => {
    const values = await form.validateFields();
    const publishedAfter = values.publishedAfter?.isValid()
      ? values.publishedAfter.toISOString()
      : undefined;
    const publishedBefore = values.publishedBefore?.isValid()
      ? values.publishedBefore.toISOString()
      : undefined;

    if (!publishedAfter) {
      message.error(t('feedItems.reindex.needStart'));
      return;
    }

    setSubmitting(true);
    try {
      const res = await reindexFeedEmbeddings({
        publishedAfter,
        publishedBefore,
        batchLimit: values.batchLimit,
      });
      if (res.skipped) {
        message.warning(t('feedItems.reindex.alreadyRunning', { jobId: res.jobId }));
      } else {
        message.success(t('feedItems.reindex.enqueued', { jobId: res.jobId }));
      }
      onClose();
    } catch (e) {
      message.error(e instanceof ApiError ? e.message : t('feedItems.reindex.enqueueFailed'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      title={t('feedItems.reindex.title')}
      open={open}
      onCancel={onClose}
      onOk={() => void handleOk()}
      confirmLoading={submitting}
      okText={t('feedItems.reindex.okText')}
      destroyOnClose
      width={560}
    >
      <Alert
        type="info"
        showIcon
        style={{ marginBottom: 16 }}
        message={t('feedItems.reindex.alertMessage')}
        description={
          <Typography.Paragraph style={{ marginBottom: 0 }} type="secondary">
            {t('feedItems.reindex.hintBefore')}{' '}
            <Link to="/jobs">{t('feedItems.reindex.hintLink')}</Link>
            {' '}
            {t('feedItems.reindex.hintAfter')}
          </Typography.Paragraph>
        }
      />
      <Form form={form} layout="vertical" requiredMark={false}>
        <Form.Item
          name="publishedAfter"
          label={t('feedItems.reindex.publishedAfter')}
          extra={t('feedItems.reindex.publishedAfterExtra')}
          rules={[{ required: true, message: t('feedItems.reindex.pickStart') }]}
        >
          <DatePicker showTime style={{ width: '100%' }} />
        </Form.Item>
        <Form.Item name="publishedBefore" label={t('feedItems.reindex.publishedBefore')} extra={t('feedItems.reindex.publishedBeforeExtra')}>
          <DatePicker showTime style={{ width: '100%' }} allowClear />
        </Form.Item>
        <Form.Item
          name="batchLimit"
          label={t('feedItems.reindex.batchLimit')}
          extra={t('feedItems.reindex.batchLimitExtra')}
          rules={[{ required: true, message: t('feedItems.reindex.needBatch') }]}
        >
          <InputNumber min={1} max={500} style={{ width: '100%' }} />
        </Form.Item>
      </Form>
    </Modal>
  );
}
