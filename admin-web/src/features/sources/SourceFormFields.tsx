import { Avatar, Button, Card, Collapse, Form, Input, InputNumber, Select, Space, Switch, Tag, Typography, Upload, message } from 'antd';
import type { FormInstance, UploadProps } from 'antd';
import { useState } from 'react';
import type { AdminSource, ResolvedSocialUser, SuggestedSourceProfile } from '@/shared/types';
import { SOURCE_ADAPTER_FORM_META, SOCIAL_PLATFORMS } from '@/shared/constants';
import {
  SOURCE_PROFILE_AUDIENCE_OPTIONS,
  SOURCE_PROFILE_CONTENT_TYPE_OPTIONS,
  SOURCE_PROFILE_GEO_MARKET_OPTIONS,
  SOURCE_PROFILE_INDUSTRY_OPTIONS,
  SOURCE_PROFILE_LANGUAGE_OPTIONS,
  SOURCE_PROFILE_UPDATE_CADENCE_OPTIONS,
  SOURCE_PROFILE_VERTICAL_OPTIONS,
} from '@/shared/constants/source-profile-taxonomy';
import { sourceRoleLabel } from '@/shared/constants/monitor-labels';
import {
  sourceEnabledFieldExtra,
  sourcePollIntervalFieldExtra,
} from '@/shared/constants/source-status-labels';
import { uploadSourceAvatar, resolveSocialUser } from '@/features/sources/api';
import { ApiError } from '@/shared/api/http';
import { useTranslation } from 'react-i18next';

const PROFILE_LIST_KEYS = ['tags', 'geoMarkets', 'verticals', 'industries', 'languages', 'contentTypes', 'topics'] as const;
const PROFILE_TEXT_KEYS = ['summary', 'coverage', 'exclusions', 'sourceRole', 'updateCadence', 'audience'] as const;

function defaultSourceProfile(sourceRole: string) {
  return {
    tags: [],
    geoMarkets: [],
    verticals: [],
    industries: [],
    languages: [],
    contentTypes: [],
    topics: [],
    updateCadence: 'daily',
    audience: 'professional',
    sourceRole,
    summary: '',
    coverage: '',
    exclusions: '',
  };
}

function defaultSourceRoleForKind(kind: string): string {
  if (kind === 'web') return 'media';
  return kind === 'social' ? 'individual' : 'media';
}

function profileListHasValues(value: unknown): boolean {
  return Array.isArray(value) && value.some((v) => String(v ?? '').trim());
}

function applySuggestedSourceProfile(form: FormInstance, suggested: SuggestedSourceProfile) {
  const currentProfile = (form.getFieldValue('sourceProfile') as Record<string, unknown> | undefined) ?? {};
  const patch: Record<string, unknown> = {};

  for (const key of PROFILE_TEXT_KEYS) {
    const current = String(currentProfile[key] ?? '').trim();
    const next = String(suggested[key] ?? '').trim();
    if (!current && next) patch[key] = next;
  }
  for (const key of PROFILE_LIST_KEYS) {
    if (!profileListHasValues(currentProfile[key]) && Array.isArray(suggested[key]) && suggested[key].length) {
      patch[key] = suggested[key];
    }
  }

  if (Object.keys(patch).length) {
    form.setFieldValue('sourceProfile', { ...currentProfile, ...patch });
  }
}

function SourceProfileFormSection({ defaultSourceRole }: { defaultSourceRole: string }) {
  const { t } = useTranslation();
  return (
    <>
      <Form.Item
        name={['sourceProfile', 'summary']}
        label={t('sources.form.aiSummary')}
        extra={t('sources.form.aiSummaryExtra')}
      >
        <Input.TextArea rows={3} />
      </Form.Item>
      <Collapse
        size="small"
        ghost
        items={[
          {
            key: 'profile',
            label: t('sources.form.profile'),
            children: (
              <>
                <Form.Item name={['sourceProfile', 'tags']} label={t('sources.form.tags')}>
                  <Select mode="tags" tokenSeparators={[',', '，']} />
                </Form.Item>
                <Form.Item name={['sourceProfile', 'geoMarkets']} label={t('sources.form.geoMarkets')}>
                  <Select mode="multiple" options={SOURCE_PROFILE_GEO_MARKET_OPTIONS} />
                </Form.Item>
                <Form.Item name={['sourceProfile', 'verticals']} label={t('sources.form.verticals')}>
                  <Select mode="multiple" options={SOURCE_PROFILE_VERTICAL_OPTIONS} showSearch optionFilterProp="label" />
                </Form.Item>
                <Form.Item name={['sourceProfile', 'industries']} label={t('sources.form.industries')}>
                  <Select mode="multiple" options={SOURCE_PROFILE_INDUSTRY_OPTIONS} />
                </Form.Item>
                <Form.Item name={['sourceProfile', 'languages']} label={t('sources.form.languages')}>
                  <Select mode="multiple" options={SOURCE_PROFILE_LANGUAGE_OPTIONS} />
                </Form.Item>
                <Form.Item name={['sourceProfile', 'contentTypes']} label={t('sources.form.contentTypes')}>
                  <Select mode="multiple" options={SOURCE_PROFILE_CONTENT_TYPE_OPTIONS} />
                </Form.Item>
                <Form.Item name={['sourceProfile', 'topics']} label={t('sources.form.topics')}>
                  <Select mode="tags" tokenSeparators={[',', '，']} />
                </Form.Item>
                <Form.Item name={['sourceProfile', 'updateCadence']} label={t('sources.form.updateCadence')}>
                  <Select options={SOURCE_PROFILE_UPDATE_CADENCE_OPTIONS} />
                </Form.Item>
                <Form.Item name={['sourceProfile', 'audience']} label={t('sources.form.audience')}>
                  <Select options={SOURCE_PROFILE_AUDIENCE_OPTIONS} />
                </Form.Item>
                <Form.Item name={['sourceProfile', 'sourceRole']} label={t('sources.form.sourceRole')} initialValue={defaultSourceRole}>
                  <Select
                    options={['media', 'individual', 'company', 'government', 'community', 'other'].map((role) => ({
                      value: role,
                      label: sourceRoleLabel(role),
                    }))}
                  />
                </Form.Item>
                <Form.Item name={['sourceProfile', 'coverage']} label={t('sources.form.coverage')}>
                  <Input.TextArea rows={2} />
                </Form.Item>
                <Form.Item name={['sourceProfile', 'exclusions']} label={t('sources.form.exclusions')}>
                  <Input.TextArea rows={2} />
                </Form.Item>
              </>
            ),
          },
        ]}
      />
    </>
  );
}

export function SourceFormFields() {
  const { t } = useTranslation();
  const form = Form.useFormInstance();
  const kind = Form.useWatch('kind', form) ?? 'rss';
  const displayName = String(Form.useWatch('displayName', form) ?? '').trim();
  const avatarUrl = String(Form.useWatch('avatarUrl', form) ?? '').trim();
  const [resolving, setResolving] = useState(false);
  const [resolved, setResolved] = useState<ResolvedSocialUser | null>(null);

  const kindLabel = (k: string) => {
    if (k === 'rss') return 'RSS';
    if (k === 'social') return t('sources.form.kindSocial');
    if (k === 'web') return t('sources.form.kindWeb');
    return k;
  };

  const socialPlatform = Form.useWatch(['config', 'platform'], form) ?? 'x';
  const socialBio = String(Form.useWatch(['config', 'bio'], form) ?? '').trim();
  const socialProfileUrl = String(Form.useWatch(['config', 'profileUrl'], form) ?? '').trim();
  const socialScreenName = String(Form.useWatch(['config', 'screenName'], form) ?? '').replace(/^@/, '').trim();

  const socialPlatformLabel = (p: string) => {
    if (p === 'x') return 'X（Twitter）';
    if (p === 'truthsocial') return 'Truth Social';
    return p;
  };

  async function handleResolveSocial() {
    const screenName = String(form.getFieldValue(['config', 'screenName']) ?? '').trim();
    const platform = String(form.getFieldValue(['config', 'platform']) ?? 'x').trim() || 'x';
    if (!screenName) {
      message.warning(t('sources.form.needHandle'));
      return;
    }
    setResolving(true);
    try {
      const user = await resolveSocialUser(platform, screenName);
      setResolved(user);
      form.setFieldsValue({
        config: {
          platform: user.platform,
          screenName: user.screenName,
          userId: user.userId,
          profileUrl: user.profileUrl,
          bio: user.bio,
        },
      });
      const currentName = String(form.getFieldValue('displayName') ?? '').trim().replace(/^@/, '');
      const resolvedHandle = String(user.screenName ?? '').replace(/^@/, '').trim().toLowerCase();
      // Empty or still a handle (incl. prior resolve stored on screenName): overwrite with display name
      if (!currentName || currentName.toLowerCase() === resolvedHandle) {
        form.setFieldValue('displayName', user.displayName);
      }
      const currentAvatarKey = String(form.getFieldValue('avatarKey') ?? '').trim();
      if (!currentAvatarKey && user.avatarKey) {
        form.setFieldValue('avatarKey', user.avatarKey);
        form.setFieldValue('avatarUrl', user.avatarUrl ?? '');
      }
      if (user.suggestedSourceProfile) {
        applySuggestedSourceProfile(form, user.suggestedSourceProfile);
      }
      message.success(t('sources.form.resolved'));
    } catch (e) {
      setResolved(null);
      message.error(e instanceof ApiError ? e.message : t('sources.form.resolveFailed'));
    } finally {
      setResolving(false);
    }
  }

  const uploadProps: UploadProps = {
    showUploadList: false,
    accept: 'image/jpeg,image/png,image/webp,image/gif,image/x-icon,image/vnd.microsoft.icon,.ico',
    beforeUpload: async (file) => {
      try {
        const res = await uploadSourceAvatar(file);
        form.setFieldValue('avatarKey', res.avatarKey);
        form.setFieldValue('avatarUrl', res.avatarUrl);
        message.success(t('sources.form.avatarUploaded'));
      } catch {
        message.error(t('sources.form.uploadFailed'));
      }
      return false;
    },
  };
  const avatarField = (
    <Form.Item label={t('sources.form.avatar')}>
      <Space align="center">
        <Avatar size={40} src={avatarUrl || undefined}>
          {(displayName || 'S').slice(0, 1).toUpperCase()}
        </Avatar>
        <Upload {...uploadProps}>
          <Button>{t('sources.form.upload')}</Button>
        </Upload>
        {avatarUrl ? (
          <Button
            type="link"
            onClick={() => {
              form.setFieldValue('avatarKey', '');
              form.setFieldValue('avatarUrl', '');
            }}
          >
            {t('sources.form.remove')}
          </Button>
        ) : null}
      </Space>
      {/* avatarKey is canonical for the backend; avatarUrl is local preview only */}
      <Form.Item name="avatarKey" hidden><Input /></Form.Item>
      <Form.Item name="avatarUrl" hidden><Input /></Form.Item>
    </Form.Item>
  );

  return (
    <>
      <Form.Item name="kind" label={t('sources.form.kind')} rules={[{ required: true }]}>
        <Select
          options={SOURCE_ADAPTER_FORM_META.map((m) => ({
            value: m.kind,
            label: kindLabel(m.kind),
          }))}
        />
      </Form.Item>
      {kind !== 'social' ? (
        <>
          <Form.Item name="displayName" label={t('sources.form.name')} rules={[{ required: true }]}>
            <Input />
          </Form.Item>
          {avatarField}
          <Form.Item name="note" label={t('sources.form.note')}>
            <Input.TextArea rows={2} />
          </Form.Item>
          <Form.Item
            name="pollIntervalSec"
            label={t('sources.form.pollInterval')}
            extra={sourcePollIntervalFieldExtra()}
          >
            <InputNumber min={60} max={86400} style={{ width: '100%' }} placeholder={t('sources.form.pollPlaceholder')} />
          </Form.Item>
          <Form.Item
            name="enabled"
            label={t('sources.form.enabled')}
            valuePropName="checked"
            extra={sourceEnabledFieldExtra()}
          >
            <Switch checkedChildren={t('sources.form.enabled')} unCheckedChildren={t('sources.form.hardStop')} />
          </Form.Item>
          <Form.Item name="sortOrder" label={t('sources.form.sortOrder')}>
            <InputNumber style={{ width: '100%' }} />
          </Form.Item>
        </>
      ) : null}

      {kind === 'rss' ? (
        <Form.Item name={['config', 'feedUrl']} label={'Feed URL'} rules={[{ required: true }]}>
          <Input />
        </Form.Item>
      ) : null}

      {kind === 'web' ? (
        <>
          <Form.Item name={['config', 'url']} label={t('sources.form.webUrl')} rules={[{ required: true }]}>
            <Input placeholder="https://example.com/news" />
          </Form.Item>
          <Form.Item name={['config', 'mode']} label={t('sources.form.webMode')} initialValue="list">
            <Select
              options={[
                { value: 'list', label: t('sources.form.modeList') },
                { value: 'sitemap', label: 'Sitemap' },
                { value: 'single_page', label: t('sources.form.modeSingle') },
              ]}
            />
          </Form.Item>
          <Collapse
            size="small"
            ghost
            items={[
              {
                key: 'web',
                label: t('sources.form.webRules'),
                children: (
                  <>
                    <Form.Item name={['config', 'listItemSelector']} label={t('sources.form.listItemSelector')}>
                      <Input placeholder="article.news-item" />
                    </Form.Item>
                    <Form.Item name={['config', 'linkSelector']} label={t('sources.form.linkSelector')}>
                      <Input placeholder="a" />
                    </Form.Item>
                    <Form.Item name={['config', 'titleSelector']} label={t('sources.form.titleSelector')}>
                      <Input placeholder="h1, a.title" />
                    </Form.Item>
                    <Form.Item name={['config', 'summarySelector']} label={t('sources.form.summarySelector')}>
                      <Input placeholder=".summary, main" />
                    </Form.Item>
                    <Form.Item name={['config', 'publishedAtSelector']} label={t('sources.form.publishedAtSelector')}>
                      <Input placeholder="time" />
                    </Form.Item>
                    <Form.Item name={['config', 'includePatterns']} label={t('sources.form.includePatterns')}>
                      <Select mode="tags" tokenSeparators={[',', '，']} />
                    </Form.Item>
                    <Form.Item name={['config', 'excludePatterns']} label={t('sources.form.excludePatterns')}>
                      <Select mode="tags" tokenSeparators={[',', '，']} />
                    </Form.Item>
                  </>
                ),
              },
            ]}
          />
        </>
      ) : null}

      {kind === 'social' ? (
        <>
          <Form.Item
            name={['config', 'platform']}
            label={t('sources.form.platform')}
            rules={[{ required: true }]}
            initialValue="x"
          >
            <Select
              options={SOCIAL_PLATFORMS.map((p) => ({ value: p, label: socialPlatformLabel(p) }))}
              onChange={(p) => {
                setResolved(null);
                if (p === 'truthsocial') {
                  form.setFieldsValue({
                    config: {
                      ...(form.getFieldValue('config') ?? {}),
                      platform: 'truthsocial',
                      screenName: 'realDonaldTrump',
                      profileUrl: 'https://truthsocial.com/@realDonaldTrump',
                    },
                  });
                }
              }}
            />
          </Form.Item>
          {socialPlatform === 'truthsocial' ? (
            <Form.Item
              name={['config', 'screenName']}
              label={t('sources.form.truthAccount')}
              rules={[{ required: true }]}
              extra={t('sources.form.truthExtra')}
              initialValue="realDonaldTrump"
            >
              <Input readOnly />
            </Form.Item>
          ) : (
            <Form.Item label={t('sources.form.xAccount')} required>
              <Space.Compact block>
                <Form.Item name={['config', 'screenName']} rules={[{ required: true }]} noStyle>
                  <Input placeholder="@handle" />
                </Form.Item>
                <Button loading={resolving} onClick={() => void handleResolveSocial()}>
                  {t('sources.form.resolve')}
                </Button>
              </Space.Compact>
            </Form.Item>
          )}
          {socialPlatform === 'truthsocial' ? (
            <Button
              style={{ marginBottom: 16 }}
              loading={resolving}
              onClick={() => void handleResolveSocial()}
            >
              {t('sources.form.resolveTrump')}
            </Button>
          ) : null}
          {resolved || displayName || socialBio ? (
            <Card size="small">
              <Card.Meta
                avatar={<Avatar size={48} src={avatarUrl || resolved?.avatarUrl || undefined}>{(displayName || socialScreenName || 'X').slice(0, 1).toUpperCase()}</Avatar>}
                title={
                  <Space size={8} wrap>
                    <Typography.Text strong>{displayName || resolved?.displayName || socialScreenName}</Typography.Text>
                    {socialScreenName ? <Tag color="blue">@{socialScreenName}</Tag> : null}
                  </Space>
                }
                description={
                  <Space direction="vertical" size={4} style={{ width: '100%' }}>
                    {socialBio ? (
                      <Typography.Paragraph type="secondary" ellipsis={{ rows: 2 }} style={{ marginBottom: 0 }}>
                        {socialBio}
                      </Typography.Paragraph>
                    ) : (
                      <Typography.Text type="secondary">{t('sources.form.bioHint')}</Typography.Text>
                    )}
                    {socialProfileUrl ? (
                      <Typography.Text type="secondary" copyable={{ text: socialProfileUrl }}>
                        {socialProfileUrl}
                      </Typography.Text>
                    ) : null}
                  </Space>
                }
              />
            </Card>
          ) : null}
          <Form.Item name="displayName" label={t('sources.form.name')}>
            <Input placeholder={t('sources.form.displayNamePlaceholder')} />
          </Form.Item>
          <Collapse
            size="small"
            ghost
            items={[
              {
                key: 'technical',
                label: t('sources.form.techOps'),
                children: (
                  <>
                    <Form.Item name={['config', 'bio']} label={t('sources.form.bio')}>
                      <Input.TextArea rows={2} />
                    </Form.Item>
                    <Form.Item name={['config', 'userId']} label={t('sources.form.userId')}>
                      <Input placeholder={t('sources.form.userIdPlaceholder')} />
                    </Form.Item>
                    <Form.Item name={['config', 'profileUrl']} label={t('sources.form.profileUrl')}>
                      <Input
                        placeholder={
                          socialPlatform === 'truthsocial'
                            ? 'https://truthsocial.com/@...'
                            : 'https://x.com/...'
                        }
                      />
                    </Form.Item>
                    {avatarField}
                    <Form.Item name="note" label={t('sources.form.note')}>
                      <Input.TextArea rows={2} />
                    </Form.Item>
                    <Form.Item
                      name="pollIntervalSec"
                      label={t('sources.form.pollInterval')}
                      extra={sourcePollIntervalFieldExtra()}
                    >
                      <InputNumber min={60} max={86400} style={{ width: '100%' }} placeholder={t('sources.form.pollPlaceholder')} />
                    </Form.Item>
                    <Form.Item
                      name="enabled"
                      label={t('sources.form.enabled')}
                      valuePropName="checked"
                      extra={sourceEnabledFieldExtra()}
                    >
                      <Switch checkedChildren={t('sources.form.enabled')} unCheckedChildren={t('sources.form.hardStop')} />
                    </Form.Item>
                    <Form.Item name="sortOrder" label={t('sources.form.sortOrder')}>
                      <InputNumber style={{ width: '100%' }} />
                    </Form.Item>
                  </>
                ),
              },
            ]}
          />
        </>
      ) : null}

      <SourceProfileFormSection defaultSourceRole={defaultSourceRoleForKind(kind)} />
    </>
  );
}

function trimOrUndef(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return trimmed || undefined;
}

function buildSocialPayload(raw: unknown, isCreate: boolean): Record<string, unknown> | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const s = raw as Record<string, unknown>;
  const screenName = trimOrUndef(s.screenName)?.replace(/^@/, '');
  if (!screenName) return undefined;
  // UpdateSourceDto / SourceSocialPatchDto: kind, platform, userId are immutable—omit to avoid forbidNonWhitelisted
  const out: Record<string, unknown> = { screenName };
  if (isCreate) {
    out.platform = trimOrUndef(s.platform) ?? 'x';
    const userId = trimOrUndef(s.userId);
    if (userId) out.userId = userId;
  }
  const profileUrl = trimOrUndef(s.profileUrl);
  const bio = trimOrUndef(s.bio);
  if (profileUrl) out.profileUrl = profileUrl;
  if (bio) out.bio = bio;
  return out;
}

function buildWebPayload(raw: unknown): Record<string, unknown> | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const w = raw as Record<string, unknown>;
  const url = trimOrUndef(w.url);
  if (!url) return undefined;
  const out: Record<string, unknown> = {
    url,
    mode: trimOrUndef(w.mode) ?? 'list',
  };
  for (const key of ['listItemSelector', 'linkSelector', 'titleSelector', 'summarySelector', 'publishedAtSelector'] as const) {
    const value = trimOrUndef(w[key]);
    if (value) out[key] = value;
  }
  const includePatterns = trimList(w.includePatterns);
  if (includePatterns) out.includePatterns = includePatterns;
  const excludePatterns = trimList(w.excludePatterns);
  if (excludePatterns) out.excludePatterns = excludePatterns;
  return out;
}

function trimList(value: unknown): string[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const out = value.map((v) => String(v ?? '').trim()).filter(Boolean);
  return out.length ? out : undefined;
}

function buildSourceProfilePayload(raw: unknown): Record<string, unknown> | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const profile = raw as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  const summary = trimOrUndef(profile.summary);
  if (summary) out.summary = summary;
  for (const key of ['coverage', 'exclusions', 'sourceRole'] as const) {
    const value = trimOrUndef(profile[key]);
    if (value) out[key] = value;
  }
  for (const key of ['tags', 'geoMarkets', 'verticals', 'industries', 'languages', 'contentTypes', 'topics'] as const) {
    const list = trimList(profile[key]);
    if (list) out[key] = list;
  }
  for (const key of ['updateCadence', 'audience'] as const) {
    const value = trimOrUndef(profile[key]);
    if (value) out[key] = value;
  }
  return Object.keys(out).length ? out : undefined;
}

export function sourceToFormValues(source: AdminSource): Record<string, unknown> {
  const cfg = source.config as Record<string, unknown> | null | undefined;
  const sourceProfile = source.sourceProfile as Record<string, unknown> | null | undefined;
  const sourceRole = defaultSourceRoleForKind(source.kind);
  return {
    kind: source.kind,
    displayName: source.displayName,
    avatarKey: source.avatarKey ?? '',
    avatarUrl: source.avatarUrl ?? '',
    note: source.note ?? '',
    pollIntervalSec: source.pollIntervalSec ?? undefined,
    enabled: source.enabled,
    sortOrder: source.sortOrder ?? 0,
    config: {
      feedUrl: typeof cfg?.feedUrl === 'string' ? cfg.feedUrl : '',
      url: typeof cfg?.url === 'string' ? cfg.url : '',
      mode: typeof cfg?.mode === 'string' ? cfg.mode : 'list',
      listItemSelector: typeof cfg?.listItemSelector === 'string' ? cfg.listItemSelector : '',
      linkSelector: typeof cfg?.linkSelector === 'string' ? cfg.linkSelector : '',
      titleSelector: typeof cfg?.titleSelector === 'string' ? cfg.titleSelector : '',
      summarySelector: typeof cfg?.summarySelector === 'string' ? cfg.summarySelector : '',
      publishedAtSelector: typeof cfg?.publishedAtSelector === 'string' ? cfg.publishedAtSelector : '',
      includePatterns: Array.isArray(cfg?.includePatterns) ? cfg.includePatterns : [],
      excludePatterns: Array.isArray(cfg?.excludePatterns) ? cfg.excludePatterns : [],
      platform: typeof cfg?.platform === 'string' ? cfg.platform : 'x',
      userId: typeof cfg?.userId === 'string' ? cfg.userId : '',
      screenName: typeof cfg?.screenName === 'string' ? cfg.screenName : '',
      profileUrl: typeof cfg?.profileUrl === 'string' ? cfg.profileUrl : '',
      bio: typeof cfg?.bio === 'string' ? cfg.bio : '',
    },
    sourceProfile: sourceProfile
      ? {
          ...defaultSourceProfile(sourceRole),
          ...sourceProfile,
        }
      : defaultSourceProfile(sourceRole),
  };
}

export function defaultCreateFormValues(): Record<string, unknown> {
  return {
    kind: 'rss',
    enabled: true,
    sortOrder: 0,
    config: {
      feedUrl: '',
      platform: 'x',
      screenName: '',
      userId: '',
      profileUrl: '',
      bio: '',
      url: '',
      mode: 'list',
      listItemSelector: '',
      linkSelector: '',
      titleSelector: '',
      summarySelector: '',
      publishedAtSelector: '',
      includePatterns: [],
      excludePatterns: [],
    },
    sourceProfile: defaultSourceProfile('media'),
  };
}

function buildConfigPayload(
  kind: string,
  raw: unknown,
  isCreate: boolean,
): Record<string, unknown> | undefined {
  if (kind === 'rss') {
    const feedUrl = trimOrUndef((raw as Record<string, unknown> | undefined)?.feedUrl);
    return feedUrl ? { feedUrl } : undefined;
  }
  if (kind === 'social') {
    return buildSocialPayload(raw, isCreate);
  }
  if (kind === 'web') {
    return buildWebPayload(raw);
  }
  return undefined;
}

export function buildSourcePayload(values: Record<string, unknown>, isCreate: boolean): Record<string, unknown> {
  const kind = values.kind as string;
  const configValues = values.config as Record<string, unknown> | undefined;
  const socialScreenName = trimOrUndef(configValues?.screenName)?.replace(/^@/, '');
  const displayName =
    trimOrUndef(values.displayName) ??
    (kind === 'social' && socialScreenName ? socialScreenName : undefined);
  const body: Record<string, unknown> = {
    displayName,
    note: values.note,
    avatarKey: typeof values.avatarKey === 'string' ? values.avatarKey : '',
  };
  if (isCreate) {
    body.kind = kind;
    body.enabled = values.enabled ?? true;
    body.sortOrder = values.sortOrder ?? 0;
  } else {
    if (values.enabled !== undefined) body.enabled = values.enabled;
    if (values.sortOrder !== undefined) body.sortOrder = values.sortOrder;
  }
  if (values.pollIntervalSec != null && values.pollIntervalSec !== '') {
    body.pollIntervalSec = values.pollIntervalSec;
  }
  const config = buildConfigPayload(kind, configValues, isCreate);
  if (config) body.config = config;
  const sourceProfile = buildSourceProfilePayload(values.sourceProfile);
  if (sourceProfile) body.sourceProfile = sourceProfile;
  return body;
}
