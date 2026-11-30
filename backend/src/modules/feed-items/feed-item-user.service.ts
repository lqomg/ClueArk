import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { FeedItem, FeedItemDocument } from './schemas/feed-item.schema';
import { serializeFeedItem } from './feed-item.serialize';
import { Monitor, MonitorDocument } from '../monitors/schemas/monitor.schema';
import { Notification, NotificationDocument } from '../intel-agent/notifications/schemas/notification.schema';
import {
  MonitorGateDecision,
  MonitorGateDecisionDocument,
} from '../intel-agent/alert/schemas/monitor-gate-decision.schema';
import {
  MonitorDevelopment,
  MonitorDevelopmentDocument,
} from '../intel-agent/developments/schemas/monitor-development.schema';
import {
  MONITOR_FEED_STRICTNESS,
  primarySubjectFeedBindings,
} from '../monitors/monitor-source-role';
import { isSocialItemSourceFeedEligible } from './feed-social-classification.util';
import { OBJECT_STORAGE } from '../object-storage/object-storage.types';
import type { ObjectStorage } from '../object-storage/object-storage.types';

const DETAIL_SELECT =
  'sourceId title link summary publishedAt clusterId social createdAt updatedAt imageUrl imageKey timePrecision';

export type FeedItemUserDetail = ReturnType<typeof serializeFeedItem> & {
  clusterId: string | null;
  clusterItemCount: number;
  clusterSourceCount: number;
  monitorId: string | null;
  monitorTitle: string | null;
};

@Injectable()
export class FeedItemUserService {
  constructor(
    @InjectModel(FeedItem.name) private readonly feedItemModel: Model<FeedItemDocument>,
    @InjectModel(Monitor.name) private readonly monitorModel: Model<MonitorDocument>,
    @InjectModel(Notification.name) private readonly notificationModel: Model<NotificationDocument>,
    @InjectModel(MonitorGateDecision.name)
    private readonly gateDecisionModel: Model<MonitorGateDecisionDocument>,
    @InjectModel(MonitorDevelopment.name)
    private readonly developmentModel: Model<MonitorDevelopmentDocument>,
    @Inject(OBJECT_STORAGE) private readonly storage: ObjectStorage,
  ) {}

  private readonly resolveAvatarUrl = (key: string | null): string | null =>
    key && this.storage.isEnabled() ? this.storage.publicUrl(key) : null;

  private canAccessViaPrimarySubjectFeed(
    monitors: Array<{ sourceBindings?: unknown }>,
    sourceIdStr: string,
    sourceKind: string,
    social: Record<string, unknown> | null | undefined,
  ): boolean {
    if (sourceKind !== 'social') return false;
    for (let i = 0; i < monitors.length; i++) {
      const bindings = primarySubjectFeedBindings(monitors[i].sourceBindings, [sourceIdStr]);
      for (let j = 0; j < bindings.length; j++) {
        const binding = bindings[j];
        if (binding.sourceId !== sourceIdStr) continue;
        const filtered = binding.feedStrictness !== MONITOR_FEED_STRICTNESS.All;
        if (isSocialItemSourceFeedEligible(social, filtered)) return true;
      }
    }
    return false;
  }

  /**
   * Users who can open the monitor may read item detail with monitorId; assertItemBelongsToMonitor first.
   * Without monitorId this path is not used, avoiding arbitrary feedItem enumeration.
   */
  private async assertUserCanAccess(
    userId: string | null,
    feedItemId: Types.ObjectId,
    sourceId: Types.ObjectId,
    accessContext: {
      sourceKind: string;
      social: Record<string, unknown> | null | undefined;
      itemText: string;
    },
    canViewMonitor: boolean,
  ): Promise<void> {
    if (canViewMonitor) return;

    if (userId) {
      const uid = new Types.ObjectId(userId);
      const notified = await this.notificationModel
        .exists({ userId: uid, feedItemId })
        .lean()
        .exec();
      if (notified) return;
    }

    if (await this.belongsToOfficialMonitor(feedItemId, sourceId)) return;

    if (userId) {
      const uid = new Types.ObjectId(userId);
      const sourceIdStr = String(sourceId);
      const monitors = await this.monitorModel
        .find({ userId: uid, deletedAt: null, sourceIds: sourceId })
        .select({ minCosine: 1, sourceBindings: 1 })
        .lean()
        .exec();
      if (monitors.length) {
        if (
          this.canAccessViaPrimarySubjectFeed(
            monitors,
            sourceIdStr,
            accessContext.sourceKind,
            accessContext.social,
          )
        ) {
          return;
        }
        return;
      }
    }

    throw new NotFoundException('feed_item_not_found');
  }

  /** Official non-deleted monitor: readable via source binding or gate on item; no subscription. Private monitors excluded. */
  private async belongsToOfficialMonitor(
    feedItemId: Types.ObjectId,
    sourceId: Types.ObjectId,
  ): Promise<boolean> {
    const bySource = await this.monitorModel
      .exists({ isOfficial: true, deletedAt: null, sourceIds: sourceId })
      .lean()
      .exec();
    if (bySource) return true;

    const gated = await this.gateDecisionModel
      .find({ feedItemId })
      .select({ monitorId: 1 })
      .lean()
      .exec();
    if (!gated.length) return false;
    const official = await this.monitorModel
      .exists({
        _id: { $in: gated.map((d) => d.monitorId) },
        isOfficial: true,
        deletedAt: null,
      })
      .lean()
      .exec();
    return Boolean(official);
  }

  /**
   * Authorization: with monitorId the item must belong to that non-deleted monitor
   * (development evidence / gate decisions / bound sources).
   */
  private async assertItemBelongsToMonitor(
    monitorId: Types.ObjectId,
    feedItemId: Types.ObjectId,
    sourceId: Types.ObjectId,
  ): Promise<void> {
    const asEvidence = await this.developmentModel
      .exists({ monitorId, evidenceItemIds: feedItemId })
      .lean()
      .exec();
    if (asEvidence) return;

    const gated = await this.gateDecisionModel
      .exists({ monitorId, feedItemId })
      .lean()
      .exec();
    if (gated) return;

    const bound = await this.monitorModel
      .exists({ _id: monitorId, deletedAt: null, sourceIds: sourceId })
      .lean()
      .exec();
    if (bound) return;

    throw new NotFoundException('feed_item_not_found');
  }

  private async resolveViewerMonitor(
    userId: string | null,
    monitorIdRaw: string | undefined,
    feedItemId: Types.ObjectId,
    sourceId: Types.ObjectId,
  ): Promise<{ monitorId: string; monitorTitle: string | null } | null> {
    if (!monitorIdRaw || !Types.ObjectId.isValid(monitorIdRaw)) return null;
    const mid = new Types.ObjectId(monitorIdRaw);
    const monitor = await this.monitorModel
      .findOne({ _id: mid, deletedAt: null })
      .select({ title: 1, userId: 1, isOfficial: 1 })
      .lean()
      .exec();
    if (!monitor) return null;

    await this.assertItemBelongsToMonitor(mid, feedItemId, sourceId);

    return { monitorId: monitorIdRaw, monitorTitle: monitor.title ?? null };
  }

  private async clusterStats(clusterId: Types.ObjectId): Promise<{ clusterItemCount: number; clusterSourceCount: number }> {
    const rows = await this.feedItemModel
      .aggregate<{ itemCount: number; sourceCount: number }>([
        { $match: { clusterId } },
        {
          $group: {
            _id: null,
            itemCount: { $sum: 1 },
            sources: { $addToSet: '$sourceId' },
          },
        },
        {
          $project: {
            itemCount: 1,
            sourceCount: { $size: '$sources' },
          },
        },
      ])
      .exec();
    const row = rows[0];
    return {
      clusterItemCount: row?.itemCount ?? 1,
      clusterSourceCount: Math.max(1, row?.sourceCount ?? 1),
    };
  }

  async getDetail(
    userId: string | null,
    feedItemId: string,
    monitorIdRaw?: string,
  ): Promise<FeedItemUserDetail> {
    if (!Types.ObjectId.isValid(feedItemId)) {
      throw new NotFoundException('feed_item_not_found');
    }
    const oid = new Types.ObjectId(feedItemId);

    const row = await this.feedItemModel
      .findById(oid)
      .select(DETAIL_SELECT)
      .populate({ path: 'sourceId', select: 'displayName kind avatarKey' })
      .lean()
      .exec();
    if (!row) throw new NotFoundException('feed_item_not_found');

    const sourcePop = row.sourceId as Types.ObjectId | { _id: Types.ObjectId; kind?: string };
    const sourceOid = sourcePop instanceof Types.ObjectId ? sourcePop : sourcePop._id;
    const sourceKind = sourcePop instanceof Types.ObjectId ? '' : String(sourcePop.kind ?? '');
    const viewerMonitor = await this.resolveViewerMonitor(
      userId,
      monitorIdRaw,
      oid,
      sourceOid,
    );
    await this.assertUserCanAccess(
      userId,
      oid,
      sourceOid,
      {
        sourceKind,
        social: (row.social as Record<string, unknown> | null | undefined) ?? null,
        itemText: `${String(row.title ?? '')} ${String(row.summary ?? '')}`.trim(),
      },
      viewerMonitor != null,
    );

    const base = serializeFeedItem(
      row as unknown as Record<string, unknown>,
      this.resolveAvatarUrl,
      this.storage.isEnabled() ? (key) => this.storage.publicUrl(key) : null,
    );

    const cid = row.clusterId;
    const cluster =
      cid instanceof Types.ObjectId
        ? await this.clusterStats(cid)
        : { clusterItemCount: 1, clusterSourceCount: 1 };

    return {
      ...base,
      clusterId: cid instanceof Types.ObjectId ? String(cid) : null,
      clusterItemCount: cluster.clusterItemCount,
      clusterSourceCount: cluster.clusterSourceCount,
      monitorId: viewerMonitor?.monitorId ?? null,
      monitorTitle: viewerMonitor?.monitorTitle ?? null,
    };
  }
}
