import { Avatar, Descriptions, Space, Tag, Typography } from 'antd';
import { Link } from 'react-router-dom';
import { SourceActiveJobStatus } from '@/features/sources/SourceActiveJobStatus';
import {
  sourceAdmissionLabel,
  sourceBindingPollLabel,
} from '@/shared/constants/source-status-labels';
import { formatDateTime } from '@/shared/utils';
import type { AdminSource } from '@/shared/types';
import { useTranslation } from 'react-i18next';
import i18n from '@/i18n';

function TagList({ items }: { items: string[] | undefined }) {
  const { t } = useTranslation();
  if (!items?.length) return <span>{t('sources.detail.noTags')}</span>;
  return (
    <Space size={[4, 4]} wrap>
      {items.map((item) => (
        <Tag key={item}>{item}</Tag>
      ))}
    </Space>
  );
}

function kindUrlLabel(kind: string): string {
  if (kind === 'rss') return 'Feed URL';
  if (kind === 'social') return i18n.t('sources.detail.profileUrl');
  return i18n.t('sources.detail.openLink');
}

function kindPrimaryUrl(source: AdminSource): string | null {
  const config = source.config;
  if (source.kind === 'rss') {
    const feed = config?.feedUrl;
    return typeof feed === 'string' && feed ? feed : null;
  }
  if (source.kind === 'social') {
    const url = config?.profileUrl;
    return typeof url === 'string' && url ? url : null;
  }
  const open = source.openUrl;
  return typeof open === 'string' && open ? open : null;
}

export function SourceDetailExpand({ source }: { source: AdminSource }) {
  const { t } = useTranslation();
  const dash = '—';
  const profile = source.sourceProfile;
  const primaryUrl = kindPrimaryUrl(source);
  const fingerprint = source.fingerprint;

  return (
    <Descriptions bordered size="small" column={{ xs: 1, sm: 1, md: 2 }} style={{ margin: '8px 0' }}>
      <Descriptions.Item label={'ID'} span={2}>
        <Typography.Text copyable>{source.id}</Typography.Text>
      </Descriptions.Item>
      {source.avatarUrl ? (
        <Descriptions.Item label={t('sources.detail.avatar')} span={2}>
          <Avatar src={source.avatarUrl} size={40} />
        </Descriptions.Item>
      ) : null}
      <Descriptions.Item label={t('sources.detail.status')}>
        <Space size={4} wrap>
          <Tag color={source.enabled ? 'success' : 'error'}>{sourceAdmissionLabel(source.enabled)}</Tag>
          {source.enabled ? (
            <Tag color={(source.monitoredByCount ?? 0) > 0 ? 'blue' : 'default'}>
              {sourceBindingPollLabel(source.monitoredByCount ?? 0)}
            </Tag>
          ) : null}
        </Space>
      </Descriptions.Item>
      <Descriptions.Item label={t('sources.detail.boundCount')}>{source.monitoredByCount ?? 0}</Descriptions.Item>
      {source.expandOrigin?.monitorId ? (
        <Descriptions.Item label={t('sources.detail.expandOrigin')} span={2}>
          <Space direction="vertical" size={2}>
            <Link to={`/monitors/${source.expandOrigin.monitorId}`}>
              {source.expandOrigin.monitorId}
            </Link>
            {source.expandOrigin.expandJobId ? (
              <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                {t('sources.detail.origin', { jobId: source.expandOrigin.expandJobId })}
              </Typography.Text>
            ) : null}
            {source.note?.trim() ? (
              <Typography.Paragraph style={{ margin: 0, whiteSpace: 'pre-wrap' }}>
                {source.note}
              </Typography.Paragraph>
            ) : null}
          </Space>
        </Descriptions.Item>
      ) : null}
      <Descriptions.Item label={t('sources.detail.sortOrder')}>{source.sortOrder ?? 0}</Descriptions.Item>
      <Descriptions.Item label={kindUrlLabel(source.kind)} span={2}>
        {primaryUrl ? (
          <Typography.Link href={primaryUrl} target="_blank" rel="noopener noreferrer">
            {primaryUrl}
          </Typography.Link>
        ) : (
          dash
        )}
      </Descriptions.Item>
      {source.kind === 'rss' && source.config?.siteUrl ? (
        <Descriptions.Item label={t('sources.detail.siteUrl')} span={2}>
          <Typography.Link href={String(source.config.siteUrl)} target="_blank" rel="noopener noreferrer">
            {String(source.config.siteUrl)}
          </Typography.Link>
        </Descriptions.Item>
      ) : null}
      {source.kind === 'social' ? (
        <>
          <Descriptions.Item label={t('sources.detail.xAccount')}>
            @{typeof source.config?.screenName === 'string' ? source.config.screenName : dash}
          </Descriptions.Item>
          <Descriptions.Item label={t('sources.detail.userId')}>
            {source.config?.userId ? <Typography.Text copyable>{String(source.config.userId)}</Typography.Text> : dash}
          </Descriptions.Item>
        </>
      ) : null}
      {fingerprint ? (
        <Descriptions.Item label={t('sources.detail.fingerprint')} span={2}>
          <Typography.Text copyable style={{ wordBreak: 'break-all' }}>
            {fingerprint}
          </Typography.Text>
        </Descriptions.Item>
      ) : null}
      <Descriptions.Item label={t('sources.detail.note')} span={2}>
        {source.note?.trim() || dash}
      </Descriptions.Item>
      {profile?.summary ? (
        <Descriptions.Item label={t('sources.detail.aiSummary')} span={2}>
          <Typography.Paragraph style={{ margin: 0, whiteSpace: 'pre-wrap' }}>{profile.summary}</Typography.Paragraph>
        </Descriptions.Item>
      ) : null}
      {profile?.coverage ? (
        <Descriptions.Item label={t('sources.detail.coverage')} span={2}>
          <Typography.Paragraph style={{ margin: 0, whiteSpace: 'pre-wrap' }}>{profile.coverage}</Typography.Paragraph>
        </Descriptions.Item>
      ) : null}
      {profile?.exclusions ? (
        <Descriptions.Item label={t('sources.detail.exclusions')} span={2}>
          {profile.exclusions}
        </Descriptions.Item>
      ) : null}
      <Descriptions.Item label={t('sources.detail.tags')} span={2}>
        <TagList items={profile?.tags} />
      </Descriptions.Item>
      <Descriptions.Item label={t('sources.detail.verticals')} span={2}>
        <TagList items={profile?.verticals} />
      </Descriptions.Item>
      <Descriptions.Item label={t('sources.detail.industries')} span={2}>
        <TagList items={profile?.industries} />
      </Descriptions.Item>
      <Descriptions.Item label={t('sources.detail.geoMarkets')} span={2}>
        <TagList items={profile?.geoMarkets} />
      </Descriptions.Item>
      <Descriptions.Item label={t('sources.detail.languages')} span={2}>
        <TagList items={profile?.languages} />
      </Descriptions.Item>
      <Descriptions.Item label={t('sources.detail.contentTypes')} span={2}>
        <TagList items={profile?.contentTypes} />
      </Descriptions.Item>
      <Descriptions.Item label={t('sources.detail.pollInterval')}>
        {source.pollIntervalSec != null
          ? `${source.pollIntervalSec}s`
          : source.enabled
            ? (source.monitoredByCount ?? 0) > 0
              ? t('sources.detail.pollDefaultBound')
              : t('sources.detail.pollSlow')
            : t('sources.detail.pollNone')}
      </Descriptions.Item>
      <Descriptions.Item label={t('sources.detail.lastPolled')}>
        {source.lastPolledAt ? formatDateTime(source.lastPolledAt) : dash}
      </Descriptions.Item>
      <Descriptions.Item label={t('sources.detail.nextPoll')}>
        {source.nextPollAt ? formatDateTime(source.nextPollAt) : dash}
      </Descriptions.Item>
      <Descriptions.Item label={t('sources.detail.currentJob')} span={2}>
        <SourceActiveJobStatus sourceId={source.id} />
      </Descriptions.Item>
      {source.kind === 'social' ? (
        <>
          <Descriptions.Item label={t('sources.detail.lastFetchOk')}>
            {typeof source.crawl?.lastSuccessAt === 'string' && source.crawl.lastSuccessAt
              ? formatDateTime(source.crawl.lastSuccessAt)
              : dash}
          </Descriptions.Item>
          <Descriptions.Item label={t('sources.detail.lastFetchError')} span={2}>
            {typeof source.crawl?.lastError === 'string' && source.crawl.lastError.trim()
              ? source.crawl.lastError
              : dash}
          </Descriptions.Item>
        </>
      ) : null}
      <Descriptions.Item label={t('sources.detail.profileUpdated')}>
        {profile?.updatedAt ? formatDateTime(profile.updatedAt) : dash}
      </Descriptions.Item>
      <Descriptions.Item label={t('sources.detail.updatedAt')}>{formatDateTime(source.updatedAt)}</Descriptions.Item>
      <Descriptions.Item label={t('sources.detail.createdAt')}>{formatDateTime(source.createdAt)}</Descriptions.Item>
      <Descriptions.Item label={t('sources.detail.actions')} span={2}>
        <Space size="middle" wrap>
          <Link to={`/feed-items?sourceId=${source.id}`}>{t('sources.detail.viewItems')}</Link>
          <Link to={`/jobs?sourceId=${source.id}`}>{t('sources.detail.relatedJobs')}</Link>
          <Link to={`/jobs?sourceId=${source.id}&unfinished=1`}>{t('sources.detail.activeJobs')}</Link>
        </Space>
      </Descriptions.Item>
    </Descriptions>
  );
}
