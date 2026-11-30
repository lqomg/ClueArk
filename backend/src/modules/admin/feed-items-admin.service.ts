import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { FeedItem, FeedItemDocument } from '../feed-items/schemas/feed-item.schema';
import { serializeFeedItem } from '../feed-items/feed-item.serialize';
import { JobSchedulerService } from '../job-center/job-scheduler.service';
import type { ListAdminFeedItemsQueryDto } from './dto/list-admin-feed-items.query.dto';
import type { ReindexFeedEmbeddingsPayload } from '../job-center/job.types';

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const LIST_SELECT =
  'sourceId title link summary publishedAt pipelineStatus clusterId itemKey guid embeddedAt createdAt updatedAt';

export type AdminFeedItemListItem = ReturnType<typeof serializeFeedItem> & {
  pipelineStatus: string | null;
  clusterId: string | null;
};

export type AdminFeedItemDetail = AdminFeedItemListItem & {
  itemKey: string;
  guid: string;
  embeddedAt: string | null;
};

@Injectable()
export class FeedItemsAdminService {
  constructor(
    @InjectModel(FeedItem.name) private readonly feedItemModel: Model<FeedItemDocument>,
    private readonly scheduler: JobSchedulerService,
  ) {}

  async list(query: ListAdminFeedItemsQueryDto): Promise<{
    items: AdminFeedItemListItem[];
    total: number;
    page: number;
    pageSize: number;
  }> {
    const page = Math.max(1, query.page ?? 1);
    const pageSize = Math.min(100, Math.max(1, query.pageSize ?? 20));
    const skip = (page - 1) * pageSize;
    const filter: Record<string, unknown> = {};

    if (query.sourceId && Types.ObjectId.isValid(query.sourceId)) {
      filter.sourceId = new Types.ObjectId(query.sourceId);
    }
    if (query.pipelineStatus === 'pending') {
      // Ingest omits pipelineStatus by default; pending embed = null / missing / literal pending
      filter.$or = [
        { pipelineStatus: 'pending' },
        { pipelineStatus: null },
        { pipelineStatus: { $exists: false } },
      ];
    } else if (query.pipelineStatus) {
      filter.pipelineStatus = query.pipelineStatus;
    }
    const search = query.search?.trim();
    if (search) {
      filter.title = { $regex: escapeRegex(search), $options: 'i' };
    }
    if (query.publishedFrom || query.publishedTo) {
      const publishedAt: Record<string, Date> = {};
      if (query.publishedFrom) {
        const from = new Date(query.publishedFrom);
        if (!Number.isNaN(from.getTime())) publishedAt.$gte = from;
      }
      if (query.publishedTo) {
        const to = new Date(query.publishedTo);
        if (!Number.isNaN(to.getTime())) publishedAt.$lte = to;
      }
      if (Object.keys(publishedAt).length) filter.publishedAt = publishedAt;
    }

    const totalPromise =
      Object.keys(filter).length === 0
        ? this.feedItemModel.estimatedDocumentCount().exec()
        : this.feedItemModel.countDocuments(filter).maxTimeMS(12_000).exec();

    const [total, rows] = await Promise.all([
      totalPromise,
      this.feedItemModel
        .find(filter)
        .select(LIST_SELECT)
        .sort({ publishedAt: -1, createdAt: -1 })
        .skip(skip)
        .limit(pageSize)
        .maxTimeMS(12_000)
        .populate({ path: 'sourceId', select: 'displayName kind' })
        .lean()
        .exec(),
    ]);

    const items: AdminFeedItemListItem[] = rows.map((row) => {
      const base = serializeFeedItem(row as unknown as Record<string, unknown>);
      const cid = row.clusterId;
      return {
        ...base,
        summary: base.summary.length > 280 ? `${base.summary.slice(0, 280)}…` : base.summary,
        pipelineStatus: row.pipelineStatus ?? null,
        clusterId: cid ? String(cid) : null,
      };
    });

    return { items, total, page, pageSize };
  }

  async getOne(feedItemId: string): Promise<AdminFeedItemDetail> {
    if (!Types.ObjectId.isValid(feedItemId)) {
      throw new NotFoundException('feed_item_not_found');
    }
    const row = await this.feedItemModel
      .findById(feedItemId)
      .select(`${LIST_SELECT}`)
      .populate({ path: 'sourceId', select: 'displayName kind' })
      .lean()
      .exec();
    if (!row) throw new NotFoundException('feed_item_not_found');

    const base = serializeFeedItem(row as unknown as Record<string, unknown>);
    const cid = row.clusterId;
    const embeddedAt = row.embeddedAt;
    return {
      ...base,
      pipelineStatus: row.pipelineStatus ?? null,
      clusterId: cid ? String(cid) : null,
      itemKey: row.itemKey ?? '',
      guid: row.guid ?? '',
      embeddedAt: embeddedAt instanceof Date ? embeddedAt.toISOString() : null,
    };
  }

  async enqueueReindexFeedEmbeddings(body: ReindexFeedEmbeddingsPayload = {}) {
    return this.scheduler.enqueueReindexFeedEmbeddings(
      {
        publishedAfter: body.publishedAfter,
        publishedBefore: body.publishedBefore,
        batchLimit: body.batchLimit,
        afterId: body.afterId,
      },
      { trigger: 'manual' },
    );
  }
}
