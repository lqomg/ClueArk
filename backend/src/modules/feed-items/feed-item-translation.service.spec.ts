import { FeedItemTranslationService } from './feed-item-translation.service';

describe('FeedItemTranslationService.translatePlainText cache', () => {
  const source =
    'Trump administration drafting ban on Chinese data center devices, sources say today';

  function createService(overrides?: {
    plainFindOne?: jest.Mock;
    completeJsonForTask?: jest.Mock;
    isTaskReady?: jest.Mock;
  }) {
    const plainFindOne = overrides?.plainFindOne ?? jest.fn().mockReturnValue({
      lean: () => ({ exec: async () => null }),
    });
    const plainUpdateOne = jest.fn().mockReturnValue({ exec: async () => undefined });
    const completeJsonForTask =
      overrides?.completeJsonForTask ??
      jest.fn().mockResolvedValue({
        data: { title: '特朗普政府据称正起草禁令', summary: '' },
        model: 'test-model',
      });
    const isTaskReady = overrides?.isTaskReady ?? jest.fn().mockResolvedValue(true);

    const service = new FeedItemTranslationService(
      {} as never,
      {} as never,
      {
        findOne: plainFindOne,
        updateOne: plainUpdateOne,
      } as never,
      {
        isTaskReady,
        completeJsonForTask,
      } as never,
    );
    return { service, plainFindOne, plainUpdateOne, completeJsonForTask, isTaskReady };
  }

  it('skips LLM when text already looks like target locale', async () => {
    const { service, completeJsonForTask } = createService();
    const out = await service.translatePlainText(
      '谷歌发布三款新 AI 模型并提升整体性能表现',
      'zh-CN',
    );
    expect(out.text).toContain('谷歌');
    expect(out.cached).toBe(true);
    expect(completeJsonForTask).not.toHaveBeenCalled();
  });

  it('returns cached translation without calling LLM on second lookup', async () => {
    const plainFindOne = jest
      .fn()
      .mockReturnValueOnce({
        lean: () => ({ exec: async () => null }),
      })
      .mockReturnValueOnce({
        lean: () => ({
          exec: async () => ({
            text: '特朗普政府据称正起草禁令',
            model: 'test-model',
          }),
        }),
      });
    const { service, completeJsonForTask, plainUpdateOne } = createService({ plainFindOne });

    const first = await service.translatePlainText(source, 'zh-CN');
    expect(first.cached).toBe(false);
    expect(completeJsonForTask).toHaveBeenCalledTimes(1);
    expect(plainUpdateOne).toHaveBeenCalled();

    const second = await service.translatePlainText(source, 'zh-CN');
    expect(second.text).toBe('特朗普政府据称正起草禁令');
    expect(second.cached).toBe(true);
    expect(completeJsonForTask).toHaveBeenCalledTimes(1);
  });

  it('prefers summary when title is leftover English', async () => {
    const { service, completeJsonForTask, plainUpdateOne } = createService({
      completeJsonForTask: jest.fn().mockResolvedValue({
        data: {
          title: source,
          summary: '特朗普政府据称正起草相关禁令并限制设备出口',
        },
        model: 'test-model',
      }),
    });
    const out = await service.translatePlainText(source, 'zh-CN');
    expect(out.text).toContain('特朗普');
    expect(completeJsonForTask).toHaveBeenCalledTimes(1);
    expect(plainUpdateOne).toHaveBeenCalled();
  });

  it('uses summary when title is empty', async () => {
    const { service, completeJsonForTask, plainUpdateOne } = createService({
      completeJsonForTask: jest.fn().mockResolvedValue({
        data: { title: '', summary: '特朗普政府据称正起草相关禁令并限制设备出口' },
        model: 'test-model',
      }),
    });
    const out = await service.translatePlainText(source, 'zh-CN');
    expect(out.text).toContain('特朗普');
    expect(out.cached).toBe(false);
    expect(completeJsonForTask).toHaveBeenCalledTimes(1);
    expect(plainUpdateOne).toHaveBeenCalled();
  });

  it('retries once and does not cache English leftover', async () => {
    const completeJsonForTask = jest
      .fn()
      .mockResolvedValueOnce({
        data: { title: source, summary: '' },
        model: 'm1',
      })
      .mockResolvedValueOnce({
        data: { title: source, summary: '' },
        model: 'm2',
      });
    const { service, plainUpdateOne } = createService({ completeJsonForTask });
    const out = await service.translatePlainText(source, 'zh-CN');
    expect(out.text).toBe(source);
    expect(out.cached).toBe(false);
    expect(completeJsonForTask).toHaveBeenCalledTimes(2);
    expect(plainUpdateOne).not.toHaveBeenCalled();
  });

  it('ignores poisoned cache and caches a valid retry', async () => {
    const plainFindOne = jest.fn().mockReturnValue({
      lean: () => ({
        exec: async () => ({
          text: source,
          model: 'bad-cache',
        }),
      }),
    });
    const completeJsonForTask = jest
      .fn()
      .mockResolvedValueOnce({
        data: { title: source, summary: '' },
        model: 'm1',
      })
      .mockResolvedValueOnce({
        data: { title: '特朗普政府据称正起草相关禁令并限制设备出口', summary: '' },
        model: 'm2',
      });
    const { service, plainUpdateOne } = createService({ plainFindOne, completeJsonForTask });
    const out = await service.translatePlainText(source, 'zh-CN');
    expect(out.text).toContain('特朗普');
    expect(out.cached).toBe(false);
    expect(completeJsonForTask).toHaveBeenCalledTimes(2);
    expect(plainUpdateOne).toHaveBeenCalled();
  });
});

describe('FeedItemTranslationService.translateTitleSummaryBatch', () => {
  it('returns one LLM call for multiple items and maps by id', async () => {
    const completeJsonForTask = jest.fn().mockResolvedValue({
      data: {
        items: [
          { id: 'a', title: '标题A', summary: '摘要A' },
          { id: 'b', title: '标题B', summary: '摘要B' },
        ],
      },
      model: 'm',
    });
    const service = new FeedItemTranslationService(
      {} as never,
      {} as never,
      {} as never,
      {
        isTaskReady: jest.fn().mockResolvedValue(true),
        completeJsonForTask,
      } as never,
    );
    const { byId } = await service.translateTitleSummaryBatch(
      [
        {
          id: 'a',
          title: 'English title A with enough letters for detection',
          summary: 'English summary A with enough letters here',
        },
        {
          id: 'b',
          title: 'English title B with enough letters for detection',
          summary: 'English summary B with enough letters here',
        },
      ],
      'zh-CN',
    );
    expect(completeJsonForTask).toHaveBeenCalledTimes(1);
    expect(completeJsonForTask).toHaveBeenCalledWith(
      'feedItemTranslation',
      expect.stringContaining('「」'),
      expect.any(String),
      expect.any(Object),
      { schemaKey: 'feedItemTranslationBatch' },
    );
    const system = String(completeJsonForTask.mock.calls[0][1]);
    expect(system).toContain('禁止中途截断');
    expect(system).toContain('未转义的英文双引号');
    expect(byId.get('a')?.title).toBe('标题A');
    expect(byId.get('b')?.summary).toBe('摘要B');
  });
});
