import { NotFoundException } from '@nestjs/common';
import { Types } from 'mongoose';
import { FeedItemUserService } from './feed-item-user.service';

function leanExecChain<T>(result: T) {
  return {
    select: jest.fn().mockReturnValue({
      lean: jest.fn().mockReturnValue({
        exec: jest.fn().mockResolvedValue(result),
      }),
    }),
    lean: jest.fn().mockReturnValue({
      exec: jest.fn().mockResolvedValue(result),
    }),
    exec: jest.fn().mockResolvedValue(result),
  };
}

describe('FeedItemUserService.getDetail guest and linkage access', () => {
  const userId = new Types.ObjectId().toString();
  const ownerId = new Types.ObjectId().toString();
  const monitorId = new Types.ObjectId().toString();
  const feedItemId = new Types.ObjectId().toString();
  const sourceId = new Types.ObjectId();

  let feedItemModel: { findById: jest.Mock; aggregate: jest.Mock };
  let monitorModel: { find: jest.Mock; findOne: jest.Mock; exists: jest.Mock };
  let gateDecisionModel: { find: jest.Mock; exists: jest.Mock };
  let developmentModel: { exists: jest.Mock };
  let notificationModel: { exists: jest.Mock };
  let service: FeedItemUserService;

  const feedRow = {
    _id: new Types.ObjectId(feedItemId),
    sourceId: { _id: sourceId, displayName: 'OpenAI', kind: 'rss', avatarKey: null },
    title: 'GPT release',
    link: 'https://example.com/a',
    summary: 'summary',
    publishedAt: new Date('2026-08-01T00:00:00.000Z'),
    clusterId: null,
    social: null,
    createdAt: new Date('2026-08-01T00:00:00.000Z'),
    updatedAt: new Date('2026-08-01T00:00:00.000Z'),
  };

  beforeEach(() => {
    feedItemModel = {
      findById: jest.fn().mockReturnValue({
        select: jest.fn().mockReturnValue({
          populate: jest.fn().mockReturnValue({
            lean: jest.fn().mockReturnValue({
              exec: jest.fn().mockResolvedValue(feedRow),
            }),
          }),
        }),
      }),
      aggregate: jest.fn(),
    };
    monitorModel = {
      find: jest.fn().mockReturnValue(leanExecChain([])),
      exists: jest.fn().mockReturnValue(leanExecChain(null)),
      findOne: jest.fn().mockReturnValue(
        leanExecChain({
          _id: new Types.ObjectId(monitorId),
          title: 'Official AI',
          userId: new Types.ObjectId(ownerId),
          isOfficial: true,
        }),
      ),
    };
    notificationModel = {
      exists: jest.fn().mockReturnValue({
        lean: jest.fn().mockReturnValue({
          exec: jest.fn().mockResolvedValue(null),
        }),
      }),
    };
    gateDecisionModel = {
      find: jest.fn().mockReturnValue(leanExecChain([])),
      exists: jest.fn().mockReturnValue(leanExecChain(null)),
    };
    developmentModel = {
      exists: jest.fn().mockReturnValue(leanExecChain({ _id: new Types.ObjectId() })),
    };
    const storage = { isEnabled: () => false, publicUrl: () => null };
    service = new FeedItemUserService(
      feedItemModel as never,
      monitorModel as never,
      notificationModel as never,
      gateDecisionModel as never,
      developmentModel as never,
      storage as never,
    );
  });

  it('allows guest with monitorId when item is development evidence', async () => {
    const detail = await service.getDetail(null, feedItemId, monitorId);
    expect(detail.title).toBe('GPT release');
    expect(detail.monitorId).toBe(monitorId);
    expect(developmentModel.exists).toHaveBeenCalled();
  });

  it('denies guest with monitorId when item is unrelated (cross-monitor)', async () => {
    developmentModel.exists.mockReturnValue(leanExecChain(null));
    gateDecisionModel.exists.mockReturnValue(leanExecChain(null));
    monitorModel.exists.mockReturnValue(leanExecChain(null));
    await expect(service.getDetail(null, feedItemId, monitorId)).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('allows monitor owner with linked evidence', async () => {
    const detail = await service.getDetail(ownerId, feedItemId, monitorId);
    expect(detail.title).toBe('GPT release');
    expect(detail.monitorId).toBe(monitorId);
  });

  it('denies without monitorId when not official', async () => {
    await expect(service.getDetail(userId, feedItemId)).rejects.toBeInstanceOf(NotFoundException);
  });

  it('allows guest without monitorId for official undeleted monitor item', async () => {
    monitorModel.exists.mockReturnValue(leanExecChain({ _id: new Types.ObjectId() }));
    const detail = await service.getDetail(null, feedItemId);
    expect(detail.title).toBe('GPT release');
  });

  it('allows item gated for an official undeleted monitor', async () => {
    const officialId = new Types.ObjectId();
    gateDecisionModel.find.mockReturnValue(leanExecChain([{ monitorId: officialId }]));
    monitorModel.exists
      .mockReturnValueOnce(leanExecChain(null))
      .mockReturnValueOnce(leanExecChain({ _id: officialId }));
    const detail = await service.getDetail(userId, feedItemId);
    expect(detail.title).toBe('GPT release');
  });
});
