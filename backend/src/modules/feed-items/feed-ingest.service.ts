import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { formatJobError } from '../job-center/job-log.util';
import { JobSchedulerService } from '../job-center/job-scheduler.service';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
/** rss-parser is CJS `export =`; default import resolves to `.default` without esModuleInterop. */
import Parser = require('rss-parser');
import { SOURCE_KIND } from '../sources/source-kind';
import { Source, SourceDocument } from '../sources/schemas/source.schema';
import { FeedItem, FeedItemDocument } from './schemas/feed-item.schema';
import { contentHash, fingerprintUrlKey } from '../sources/fingerprint.util';
import type { SocialIngestBodyDto } from './dto/social-ingest.dto';
import { extractWebSourceItems, type WebSourceMode } from './web-source-extract.util';
import { applyRssPublishedAtFeedCorrection } from './rss-published-at-corrections';
import {
  normalizeSummaryForStore,
} from './feed-llm.constants';
import { classifySocialFeedItem } from './feed-social-classification.util';
import {
  capFuturePublishedAtWithPrecision,
  coalescePublishedAtWithPrecision,
  maxAllowedPublishedAt,
  normalizePublishedAtWithPrecision,
  resolveWebListPublishedAt,
} from './published-at.util';
import { pickRssSummaryFieldText, rssFieldLink, rssFieldText } from './rss-field-text.util';
import { pickFirstHttpImage, pickRssImageUrl } from './rss-image.util';

const FETCH_TIMEOUT_MS = 10_000;
const MAX_ITEMS_PER_FEED = 200;
const MAX_WEB_ITEMS_PER_SOURCE = 80;

/** Some sites return HTML for non-browser UA, breaking rss-parser. */
const RSS_FETCH_USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

function stripTags(raw: string): string {
  if (!raw) return '';
  return raw
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function truncate(s: string, max: number): string {
  if (s.length <= max) return s;
  return s.slice(0, max);
}

function readableIngestText(raw: string): string {
  return stripTags(raw).trim();
}

function ingestTitleFromString(value: string): string | null {
  const raw = readableIngestText(value);
  return raw ? truncate(raw, 500) : null;
}

function ingestTitleFromRssField(value: unknown): string | null {
  return ingestTitleFromString(rssFieldText(value));
}

function ingestSummaryFromString(value: string): string | null {
  const summary = normalizeSummaryForStore(readableIngestText(value));
  return summary ? summary : null;
}

function resolveItemLink(feedBase: string, rawLink?: unknown): string | null {
  const t = rssFieldLink(rawLink);
  if (!t) return null;
  try {
    return new URL(t, feedBase).toString();
  } catch {
    return null;
  }
}

function guidString(guid: unknown): string {
  if (typeof guid === 'string') return guid.trim();
  if (guid && typeof guid === 'object' && 'value' in guid && typeof (guid as { value: unknown }).value === 'string') {
    return String((guid as { value: string }).value).trim();
  }
  return '';
}

function itemKeyFromEntry(feedBase: string, linkRaw: unknown, guidRaw: string): string | null {
  const abs = resolveItemLink(feedBase, linkRaw);
  if (abs) {
    const norm = fingerprintUrlKey(abs) ?? abs;
    return contentHash(norm);
  }
  if (guidRaw) {
    return contentHash(`guid:${guidRaw}`);
  }
  return null;
}

function itemKeyFromUrl(link: string): string | null {
  const norm = fingerprintUrlKey(link) ?? link.trim();
  return norm ? contentHash(norm) : null;
}

function socialItemKey(postId: string, linkRaw: string | undefined): string | null {
  const id = postId.trim();
  if (id) {
    return contentHash(`social:post:${id}`);
  }
  return itemKeyFromEntry(linkRaw ?? '', linkRaw, '');
}

async function fetchRssXml(url: string): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      redirect: 'follow',
      signal: controller.signal,
      headers: {
        'user-agent': RSS_FETCH_USER_AGENT,
        accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml, */*',
      },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const text = await res.text();
    if (!text.trim()) throw new Error(`HTTP ${res.status} empty body`);
    const head = text.slice(0, 256).toLowerCase();
    if (head.includes('<html') || head.includes('<!doctype html')) {
      throw new Error('RSS expected, got HTML');
    }
    return text;
  } finally {
    clearTimeout(timer);
  }
}

export type SocialIngestSummary = {
  sourceId: string;
  fetchRunId: string;
  upserted: number;
  itemsProcessed: number;
  itemsSkipped: number;
  durationMs: number;
};

@Injectable()
export class FeedIngestService {
  private readonly logger = new Logger(FeedIngestService.name);
  private readonly parser: Parser;

  constructor(
    @InjectModel(Source.name) private readonly sourceModel: Model<SourceDocument>,
    @InjectModel(FeedItem.name) private readonly feedItemModel: Model<FeedItemDocument>,
    private readonly scheduler: JobSchedulerService,
  ) {
    this.parser = new Parser({
      timeout: FETCH_TIMEOUT_MS,
      maxRedirects: 5,
      customFields: {
        item: [
          ['media:content', 'mediaContent', { keepArray: true }],
          ['media:thumbnail', 'mediaThumbnail'],
        ],
      },
    });
  }

  private async sourceDisplayName(sourceId: Types.ObjectId): Promise<string> {
    const row = await this.sourceModel.findById(sourceId).select({ displayName: 1 }).lean().exec();
    return row?.displayName?.trim() || String(sourceId);
  }

  private logIngestFailure(
    channel: 'RSS' | 'WEB',
    sourceId: Types.ObjectId,
    label: string,
    targetUrl: string,
    err: unknown,
  ): void {
    const detail = formatJobError(err, FETCH_TIMEOUT_MS);
    this.logger.warn(
      `${channel} 拉取失败 [${label}] ${targetUrl}: ${detail} sourceId=${String(sourceId)}`,
    );
  }

  /**
   * Heng suggest: no DB write; count items that would pass formal ingest rules.
   * Preflight before create to avoid failed soft-delete tombstones.
   */
  async probeRssFeedItemCount(feedUrl: string): Promise<number> {
    const xml = await fetchRssXml(feedUrl);
    const feed = await this.parser.parseString(xml);
    const feedBase = feed.link?.trim() || feed.feedUrl?.trim() || feedUrl;
    let count = 0;
    for (const it of (feed.items ?? []).slice(0, MAX_ITEMS_PER_FEED)) {
      const guid = guidString(it.guid);
      const linkResolved = resolveItemLink(feedBase, it.link) ?? resolveItemLink(feedUrl, it.link);
      const itemKey = itemKeyFromEntry(feedBase, it.link, guid);
      if (!itemKey || !linkResolved) continue;
      const title = ingestTitleFromRssField(it.title);
      const summary = ingestSummaryFromString(pickRssSummaryFieldText(it));
      if (!title || !summary) continue;
      count += 1;
    }
    return count;
  }

  /** Approximate new docs from bulkWrite upserts; here counts modified + upserted */
  async ingestOneSource(
    sourceId: Types.ObjectId,
    feedUrl: string,
    opts?: { notificationMode?: 'realtime' | 'historical_backfill' },
  ): Promise<number> {
    const label = await this.sourceDisplayName(sourceId);
    try {
      return await this.ingestOneSourceInner(sourceId, feedUrl, opts?.notificationMode);
    } catch (e) {
      this.logIngestFailure('RSS', sourceId, label, feedUrl, e);
      throw e;
    }
  }

  async ingestOneWebSource(
    sourceId: Types.ObjectId,
    web: {
      url: string;
      mode?: WebSourceMode;
      listItemSelector?: string;
      linkSelector?: string;
      titleSelector?: string;
      summarySelector?: string;
      publishedAtSelector?: string;
      includePatterns?: string[];
      excludePatterns?: string[];
    },
    opts?: { notificationMode?: 'realtime' | 'historical_backfill' },
  ): Promise<number> {
    const label = await this.sourceDisplayName(sourceId);
    try {
      return await this.ingestOneWebSourceInner(sourceId, web, opts?.notificationMode);
    } catch (e) {
      this.logIngestFailure('WEB', sourceId, label, web.url, e);
      await this.sourceModel
        .updateOne(
          { _id: sourceId },
          {
            $set: {
              'web.lastErrorAt': new Date(),
              'web.lastError': formatJobError(e, FETCH_TIMEOUT_MS).slice(0, 500),
            },
          },
        )
        .exec();
      throw e;
    }
  }

  private shouldKeepWebLink(
    link: string,
    includePatterns: string[] | undefined,
    excludePatterns: string[] | undefined,
  ): boolean {
    const haystack = link.toLowerCase();
    const includes = (includePatterns ?? []).map((x) => x.trim().toLowerCase()).filter(Boolean);
    const excludes = (excludePatterns ?? []).map((x) => x.trim().toLowerCase()).filter(Boolean);
    if (includes.length && !includes.some((pattern) => haystack.includes(pattern))) return false;
    if (excludes.some((pattern) => haystack.includes(pattern))) return false;
    return true;
  }

  private async fetchWebHtml(url: string): Promise<string> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
    try {
      const res = await fetch(url, {
        redirect: 'follow',
        signal: controller.signal,
        headers: {
          'user-agent': RSS_FETCH_USER_AGENT,
          accept: 'text/html, application/xhtml+xml, application/xml;q=0.9, */*;q=0.8',
        },
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const text = await res.text();
      if (!text.trim()) throw new Error(`HTTP ${res.status} empty body`);
      return text;
    } finally {
      clearTimeout(timer);
    }
  }

  private async ingestOneWebSourceInner(
    sourceId: Types.ObjectId,
    web: {
      url: string;
      mode?: WebSourceMode;
      listItemSelector?: string;
      linkSelector?: string;
      titleSelector?: string;
      summarySelector?: string;
      publishedAtSelector?: string;
      includePatterns?: string[];
      excludePatterns?: string[];
    },
    notificationMode?: 'realtime' | 'historical_backfill',
  ): Promise<number> {
    const html = await this.fetchWebHtml(web.url);
    const now = new Date();
    const extracted = extractWebSourceItems({
      html,
      baseUrl: web.url,
      mode: web.mode ?? 'list',
      listItemSelector: web.listItemSelector,
      linkSelector: web.linkSelector,
      titleSelector: web.titleSelector,
      summarySelector: web.summarySelector,
      publishedAtSelector: web.publishedAtSelector,
      maxItems: MAX_WEB_ITEMS_PER_SOURCE,
    }).filter((item) => this.shouldKeepWebLink(item.link, web.includePatterns, web.excludePatterns));

    const ops: {
      updateOne: {
        filter: { sourceId: Types.ObjectId; itemKey: string };
        update: { $setOnInsert: Record<string, unknown> };
        upsert: boolean;
      };
    }[] = [];

    const mode = web.mode ?? 'list';
    for (const item of extracted) {
      const itemKey = itemKeyFromUrl(item.link);
      if (!itemKey) continue;
      const title = ingestTitleFromString(item.title);
      const summary = ingestSummaryFromString(item.summary);
      if (!title || !summary) continue;
      // list: never fake publishedAt with fetch time (breaks history window; old notices become today's development)
      const published =
        mode === 'list'
          ? resolveWebListPublishedAt(item.publishedAt, now)
          : coalescePublishedAtWithPrecision(
              capFuturePublishedAtWithPrecision(
                item.publishedAt
                  ? { date: item.publishedAt, precision: 'instant' }
                  : null,
                now,
              ),
              now,
            );
      if (!published) continue;
      ops.push({
        updateOne: {
          filter: { sourceId, itemKey },
          update: {
            $setOnInsert: {
              sourceId,
              itemKey,
              link: truncate(item.link, 2048),
              title,
              summary: truncate(summary, 50000),
              publishedAt: published.date,
              timePrecision: published.precision,
              guid: '',
            },
          },
          upsert: true,
        },
      });
    }

    let upserted = 0;
    if (ops.length) {
      const res = await this.feedItemModel.bulkWrite(ops, { ordered: false });
      upserted = res.upsertedCount ?? 0;
      await this.repairFuturePublishedAtForSource(sourceId, now);
      await this.enqueueUpsertedItems(sourceId, res, notificationMode);
    }
    await this.sourceModel
      .updateOne(
        { _id: sourceId },
        {
          $set: {
            'web.lastSuccessAt': now,
            'web.lastContentHash': contentHash(html),
            'web.lastError': '',
            'web.lastErrorAt': null,
          },
        },
      )
      .exec();
    return upserted;
  }

  private async ingestOneSourceInner(
    sourceId: Types.ObjectId,
    feedUrl: string,
    notificationMode?: 'realtime' | 'historical_backfill',
  ): Promise<number> {
    const xml = await fetchRssXml(feedUrl);
    const feed = await this.parser.parseString(xml);
    const feedBase = feed.link?.trim() || feed.feedUrl?.trim() || feedUrl;
    const now = new Date();

    const ops: {
      updateOne: {
        filter: { sourceId: Types.ObjectId; itemKey: string };
        update: { $setOnInsert: Record<string, unknown> };
        upsert: boolean;
      };
    }[] = [];
    const items = (feed.items ?? []).slice(0, MAX_ITEMS_PER_FEED);

    for (let j = 0; j < items.length; j++) {
      const it = items[j];
      const guid = guidString(it.guid);
      const linkResolved = resolveItemLink(feedBase, it.link) ?? resolveItemLink(feedUrl, it.link);
      const itemKey = itemKeyFromEntry(feedBase, it.link, guid);
      if (!itemKey || !linkResolved) continue;

      const title = ingestTitleFromRssField(it.title);
      // Do not prefer contentSnippet: PH Atom drops tagline, leaves Discussion|Link
      const summary = ingestSummaryFromString(pickRssSummaryFieldText(it));
      if (!title || !summary) continue;

      const publishedAtRaw = it.isoDate ?? it.pubDate ?? null;
      const parsed = normalizePublishedAtWithPrecision(publishedAtRaw, { now });
      const correctedDate = applyRssPublishedAtFeedCorrection(
        feedUrl,
        parsed?.date ?? null,
      );
      const published = coalescePublishedAtWithPrecision(
        capFuturePublishedAtWithPrecision(
          correctedDate
            ? { date: correctedDate, precision: parsed?.precision ?? 'instant' }
            : null,
          now,
        ),
        now,
      );

      ops.push({
        updateOne: {
          filter: { sourceId, itemKey },
          update: {
            $setOnInsert: {
              sourceId,
              itemKey,
              link: truncate(linkResolved, 2048),
              title,
              summary,
              publishedAt: published.date,
              timePrecision: published.precision,
              guid: truncate(guid, 512),
              imageUrl: pickRssImageUrl(it as unknown as Record<string, unknown>),
            },
          },
          upsert: true,
        },
      });
    }

    if (!ops.length) return 0;
    const res = await this.feedItemModel.bulkWrite(ops, { ordered: false });
    await this.repairFuturePublishedAtForSource(sourceId, now);
    await this.enqueueUpsertedItems(sourceId, res, notificationMode);
    return res.upsertedCount ?? 0;
  }

  private async enqueueUpsertedItems(
    sourceId: Types.ObjectId,
    res: { upsertedIds?: Record<number, Types.ObjectId> },
    notificationMode?: 'realtime' | 'historical_backfill',
  ): Promise<void> {
    const upserted = res.upsertedIds;
    if (!upserted) return;
    const ids = Object.keys(upserted).map((key) => upserted[key as unknown as number]);
    if (!ids.length) return;

    const src = await this.sourceModel
      .findById(sourceId)
      .select({ enabled: 1, deletedAt: 1 })
      .lean()
      .exec();
    if (!src || src.deletedAt || src.enabled === false) return;
    const sid = String(sourceId);
    const enqueueOpts = notificationMode
      ? { trigger: 'pipeline' as const, notificationMode }
      : { trigger: 'pipeline' as const };
    for (const id of ids) {
      await this.scheduler.enqueueProcessNewItem(String(id), sid, enqueueOpts);
    }
    this.logger.debug(`event=ingest_pipeline_enqueued sourceId=${sid} count=${ids.length}`);
  }

  private maxPostIdFromItems(items: { guid?: string }[]): string | null {
    let max: bigint | null = null;
    let maxStr: string | null = null;
    for (const it of items) {
      const id = (it.guid ?? '').trim();
      if (!id) continue;
      try {
        const v = BigInt(id);
        if (max === null || v > max) {
          max = v;
          maxStr = id;
        }
      } catch {
        if (!maxStr) maxStr = id;
      }
    }
    return maxStr;
  }

  async ingestSocialBatch(dto: SocialIngestBodyDto): Promise<SocialIngestSummary & { latestPostId: string | null }> {
    const started = Date.now();
    const now = new Date();
    const sourceId = new Types.ObjectId(dto.sourceId);
    const source = await this.sourceModel
      .findOne({
        _id: sourceId,
        enabled: true,
        kind: SOURCE_KIND.SOCIAL,
        $or: [{ deletedAt: null }, { deletedAt: { $exists: false } }],
      })
      .lean()
      .exec();

    if (!source) {
      throw new NotFoundException('source_not_found_or_disabled');
    }
    const social = source.social as
      | { platform?: string; profileUrl?: string; screenName?: string; lastSuccessAt?: Date | null }
      | undefined;
    const isInitialSocialCrawl = social?.lastSuccessAt == null;
    const feedBase =
      social?.profileUrl?.trim() ||
      (social?.screenName ? `https://x.com/${social.screenName.replace(/^@/, '')}` : 'https://x.com');

    const ops: {
      updateOne: {
        filter: { sourceId: Types.ObjectId; itemKey: string };
        update: { $setOnInsert: Record<string, unknown> };
        upsert: boolean;
      };
    }[] = [];
    let itemsSkipped = 0;
    const slice = dto.items.slice(0, MAX_ITEMS_PER_FEED);

    for (let i = 0; i < slice.length; i++) {
      const it = slice[i];
      const guid = (it.guid ?? '').trim();
      const linkResolved =
        resolveItemLink(feedBase, it.link) ??
        (() => {
          try {
            return new URL(it.link.trim()).toString();
          } catch {
            return null;
          }
        })();
      const itemKey = socialItemKey(guid, it.link) ?? itemKeyFromEntry(feedBase, it.link, guid);
      if (!itemKey || !linkResolved) {
        itemsSkipped += 1;
        continue;
      }

      const title = ingestTitleFromString(it.title);
      const summary = ingestSummaryFromString(it.summary ?? '');
      if (!title || !summary) {
        itemsSkipped += 1;
        continue;
      }
      const socialMeta = classifySocialFeedItem({
        platform: social?.platform ?? 'x',
        postId: guid,
        title,
        summary,
        sourceScreenName: social?.screenName,
        social: it.social,
      });

      const published = coalescePublishedAtWithPrecision(
        capFuturePublishedAtWithPrecision(
          normalizePublishedAtWithPrecision(it.publishedAt, { now }),
          now,
        ),
        now,
      );

      ops.push({
        updateOne: {
          filter: { sourceId, itemKey },
          update: {
            $setOnInsert: {
              sourceId,
              itemKey,
              link: truncate(linkResolved, 2048),
              title,
              summary: truncate(summary, 50000),
              publishedAt: published.date,
              timePrecision: published.precision,
              guid: truncate(guid, 512),
              social: socialMeta,
              imageUrl: pickFirstHttpImage(it.mediaUrls),
            },
          },
          upsert: true,
        },
      });
    }

    let upserted = 0;
    if (ops.length) {
      const res = await this.feedItemModel.bulkWrite(ops, { ordered: false });
      upserted = res.upsertedCount ?? 0;
      await this.repairFuturePublishedAtForSource(sourceId, now);
      await this.enqueueUpsertedItems(
        sourceId,
        res,
        isInitialSocialCrawl ? 'historical_backfill' : undefined,
      );
    }

    const durationMs = Date.now() - started;
    const latestPostId = this.maxPostIdFromItems(slice);
    this.logger.debug(
      `社交 ingest：source=${dto.sourceId} run=${dto.fetchRunId} upsert 新建≈${upserted} 条，${durationMs}ms`,
    );

    return {
      sourceId: dto.sourceId,
      fetchRunId: dto.fetchRunId,
      upserted,
      itemsProcessed: ops.length,
      itemsSkipped,
      durationMs,
      latestPostId,
    };
  }

  private async repairFuturePublishedAtForSource(sourceId: Types.ObjectId, now: Date): Promise<void> {
    await this.feedItemModel
      .updateMany(
        { sourceId, publishedAt: { $gt: maxAllowedPublishedAt(now) } },
        [{ $set: { publishedAt: now } }],
      )
      .exec();
  }
}
