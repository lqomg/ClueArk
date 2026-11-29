import { UnauthorizedException } from '@nestjs/common';
import { Types } from 'mongoose';
import { FeedItemTranslationService } from './feed-item-translation.service';

describe('FeedItemTranslationService guest anti-abuse', () => {
  it('returns cached translation for guests without calling LLM', async () => {
    const feedItemId = new Types.ObjectId().toString();
    const oid = new Types.ObjectId(feedItemId);
    const feedItemModel = {
      findById: jest.fn().mockReturnValue({
        lean: jest.fn().mockReturnValue({
          exec: jest.fn().mockResolvedValue({
            _id: oid,
            title: 'Hello',
            summary: 'World news about markets today',
          }),
        }),
      }),
    };
    const translationModel = {
      findOne: jest.fn().mockReturnValue({
        lean: jest.fn().mockReturnValue({
          exec: jest.fn().mockResolvedValue({
            title: '你好',
            summary: '关于市场的今日新闻',
          }),
        }),
      }),
    };
    const llmRouter = {
      isTaskReady: jest.fn(),
      completeJsonForTask: jest.fn(),
    };
    const svc = new FeedItemTranslationService(
      feedItemModel as never,
      translationModel as never,
      { findOne: jest.fn() } as never,
      llmRouter as never,
    );
    const out = await svc.getTranslation(feedItemId, 'zh-CN', { allowLiveLlm: false });
    expect(out.cached).toBe(true);
    expect(out.title).toBe('你好');
    expect(llmRouter.isTaskReady).not.toHaveBeenCalled();
  });

  it('rejects guest cache miss with login_required_for_translation', async () => {
    const feedItemId = new Types.ObjectId().toString();
    const feedItemModel = {
      findById: jest.fn().mockReturnValue({
        lean: jest.fn().mockReturnValue({
          exec: jest.fn().mockResolvedValue({
            _id: new Types.ObjectId(feedItemId),
            title: 'Hello',
            summary: 'World',
          }),
        }),
      }),
    };
    const translationModel = {
      findOne: jest.fn().mockReturnValue({
        lean: jest.fn().mockReturnValue({
          exec: jest.fn().mockResolvedValue(null),
        }),
      }),
    };
    const llmRouter = {
      isTaskReady: jest.fn(),
      completeJsonForTask: jest.fn(),
    };
    const svc = new FeedItemTranslationService(
      feedItemModel as never,
      translationModel as never,
      { findOne: jest.fn() } as never,
      llmRouter as never,
    );
    await expect(
      svc.getTranslation(feedItemId, 'zh-CN', { allowLiveLlm: false }),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    expect(llmRouter.isTaskReady).not.toHaveBeenCalled();
  });
});
