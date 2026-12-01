import { BadRequestException, Injectable } from '@nestjs/common';
import type { CrawlSocialPayload, SourcePollPayload } from '../../job-center/job.types';
import { SocialFetchService } from '../../twidata/social-fetch.service';
import type { SocialSourceConfig, SourceConfig } from '../source-config.types';
import { parseSocialPlatform, SOCIAL_PLATFORM, socialProfileUrl } from '../social-platform';
import { SOURCE_KIND } from '../source-kind';
import { SocialPlatformRegistry } from './social/social-platform.registry';
import type { SourceFormMeta } from './source-form.meta';
import type {
  SourceAdapterView,
  SourceIngestAdapter,
  SourceJobEnqueue,
} from './source-ingest.adapter';
import { sourceLastSuccessRaw } from './source-last-success.util';

@Injectable()
export class SocialSourceAdapter implements SourceIngestAdapter {
  readonly kind = SOURCE_KIND.SOCIAL;
  readonly formMeta: SourceFormMeta = {
    kind: SOURCE_KIND.SOCIAL,
    labelKey: 'sources.form.kindSocial',
    jobType: 'crawl_social',
    requiresExternalConfig: true,
    notes: 'Requires SOCIAL_UPSTREAM_VENDOR key (twidata or tweetapi)',
  };

  constructor(
    private readonly socialFetch: SocialFetchService,
    private readonly platforms: SocialPlatformRegistry,
  ) {}

  parseConfig(raw: Record<string, unknown>): SocialSourceConfig {
    const platform =
      parseSocialPlatform(String(raw.platform ?? '')) ??
      (String(raw.platform ?? '').trim().toLowerCase() === SOCIAL_PLATFORM.TRUTHSOCIAL
        ? SOCIAL_PLATFORM.TRUTHSOCIAL
        : null);
    if (!platform) throw new BadRequestException('social_platform_required');
    const screenName = String(raw.screenName ?? '')
      .replace(/^@/, '')
      .trim();
    if (!screenName) throw new BadRequestException('social_screen_name_required');
    const userId = String(raw.userId ?? '').trim();
    if (!userId) throw new BadRequestException('social_user_id_required');
    const profileUrl = String(raw.profileUrl ?? '').trim();
    const bio = String(raw.bio ?? '').trim();
    return {
      platform,
      userId,
      screenName,
      profileUrl: profileUrl || socialProfileUrl(platform, screenName),
      bio,
    };
  }

  buildFingerprint(config: SourceConfig | Record<string, unknown>): string | null {
    const cfg = config as SocialSourceConfig;
    const platform = String(cfg.platform ?? '').trim();
    const userId = String(cfg.userId ?? '').trim();
    if (!platform || !userId) return null;
    return `social|${platform}|${userId}`;
  }

  openUrl(source: SourceAdapterView): string {
    const cfg = (source.config ?? {}) as SocialSourceConfig;
    if (cfg.profileUrl?.trim()) return cfg.profileUrl.trim();
    const sn = cfg.screenName?.replace(/^@/, '').trim();
    const platform = parseSocialPlatform(cfg.platform ?? '') ?? SOCIAL_PLATFORM.X;
    if (sn) {
      const handler = this.platforms.tryGet(platform);
      if (handler) return handler.profileUrl(sn);
      return socialProfileUrl(platform, sn);
    }
    return '';
  }

  lastSuccessAt(source: SourceAdapterView): Date | string | null | undefined {
    return sourceLastSuccessRaw(source);
  }

  canEnqueue(source: SourceAdapterView): boolean {
    const cfg = (source.config ?? {}) as SocialSourceConfig;
    return Boolean(cfg.userId?.trim());
  }

  isIngestConfigured(): boolean {
    return this.socialFetch.isConfigured();
  }

  toJobEnqueue(source: SourceAdapterView): SourceJobEnqueue | null {
    const cfg = (source.config ?? {}) as SocialSourceConfig;
    const userId = cfg.userId?.trim();
    if (!userId || source._id == null) return null;
    const platform =
      parseSocialPlatform(cfg.platform ?? '') ??
      (cfg.platform === SOCIAL_PLATFORM.TRUTHSOCIAL
        ? SOCIAL_PLATFORM.TRUTHSOCIAL
        : SOCIAL_PLATFORM.X);
    return {
      type: 'crawl_social',
      payload: {
        sourceId: String(source._id),
        platform,
        userId,
        screenName: (cfg.screenName ?? '').replace(/^@/, '').trim(),
        lastSeenPostId: source.crawl?.cursor ?? null,
      },
    };
  }

  async ingest(payload: SourcePollPayload | CrawlSocialPayload): Promise<Record<string, unknown>> {
    return this.socialFetch.runCrawlSocial(payload as CrawlSocialPayload);
  }
}
