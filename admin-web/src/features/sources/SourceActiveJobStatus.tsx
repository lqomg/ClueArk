import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Spin, Tag } from 'antd';
import { getSourceActiveJob } from '@/features/jobs/api';
import { jobStatusLabel, jobTypeLabel } from '@/shared/constants/job-labels';
import { formatDateTime } from '@/shared/utils';
import type { AdminJobRow } from '@/shared/types';
import { useTranslation } from 'react-i18next';

const statusColor: Record<string, string> = {
  completed: 'success',
  failed: 'error',
  active: 'processing',
  queued: 'warning',
  pending: 'default',
  cancelled: 'default',
};

export function SourceActiveJobStatus({ sourceId }: { sourceId: string }) {
  const { t } = useTranslation();
  const [loading, setLoading] = useState(true);
  const [job, setJob] = useState<AdminJobRow | null>(null);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    getSourceActiveJob(sourceId)
      .then((row) => {
        if (alive) setJob(row);
      })
      .catch(() => {
        if (alive) setJob(null);
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [sourceId]);

  if (loading) {
    return <Spin size="small" />;
  }
  if (!job) {
    return <span>{t('sources.activeJob.none')}</span>;
  }

  return (
    <span>
      <Tag color={statusColor[job.status] ?? 'default'}>{jobStatusLabel(job.status)}</Tag>
      <span style={{ marginLeft: 8 }}>{jobTypeLabel(job.type)}</span>
      {job.queuedAt ? (
        <span style={{ marginLeft: 8, color: 'rgba(0,0,0,0.45)', fontSize: 12 }}>
          {formatDateTime(job.queuedAt)}
        </span>
      ) : null}
      <Link to={`/jobs?sourceId=${sourceId}&unfinished=1`} style={{ marginLeft: 8 }}>
        {t('sources.activeJob.view')}
      </Link>
    </span>
  );
}
