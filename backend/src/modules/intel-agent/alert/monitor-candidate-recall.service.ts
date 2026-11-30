import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { Monitor, MonitorDocument } from '../../monitors/schemas/monitor.schema';

export type MonitorRecallOrigin = 'bound_source';

export type MonitorCandidate = {
  monitor: MonitorDocument;
  origins: MonitorRecallOrigin[];
};

@Injectable()
export class MonitorCandidateRecallService {
  constructor(
    @InjectModel(Monitor.name)
    private readonly monitorModel: Model<MonitorDocument>,
  ) {}

  /**
   * 热路径 / 冷启动评估：只召回绑定了该信源的监控。
   * 匹配不以语义分面跨源扩散。
   */
  async recall(params: {
    sourceId: string;
    monitorIds?: string[];
  }): Promise<MonitorCandidate[]> {
    if (!Types.ObjectId.isValid(params.sourceId)) return [];
    const requestedIds = (params.monitorIds ?? [])
      .filter((id) => Types.ObjectId.isValid(id))
      .map((id) => new Types.ObjectId(id));
    const idFilter = requestedIds.length ? { _id: { $in: requestedIds } } : {};
    /**
     * 热路径：只召回 ready 监控。
     * 冷启动/指定 monitorIds（bootstrap baseline）：允许 processing，
     * 否则 sync 评估时 createStatus 尚未 mark ready → 全员 not_evaluated。
     */
    const docs = await this.monitorModel
      .find({
        deletedAt: null,
        pausedAt: null,
        ...(requestedIds.length ? {} : { createStatus: 'ready' }),
        ...idFilter,
        sourceIds: new Types.ObjectId(params.sourceId),
      })
      .select({
        _id: 1,
        userId: 1,
        title: 1,
        titleI18n: 1,
        isOfficial: 1,
        description: 1,
        topicPrompt: 1,
        topicScope: 1,
        keywords: 1,
        entities: 1,
        sourceBindings: 1,
        sourceIds: 1,
        minCosine: 1,
        judge: 1,
        criteriaPromptDefault: 1,
        monitorType: 1,
        baselineStatus: 1,
        historySeededAt: 1,
        createdAt: 1,
      })
      .lean()
      .exec();

    return docs.map((monitor) => ({
      monitor: monitor as unknown as MonitorDocument,
      origins: ['bound_source'],
    }));
  }
}
