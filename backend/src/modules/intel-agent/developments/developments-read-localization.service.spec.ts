import { Types } from 'mongoose';
import {
  DevelopmentsReadLocalizationService,
  hashDevelopmentSourceText,
} from './developments-read-localization.service';
import type { DevelopmentListItem } from './developments.service';

function baseItem(overrides: Partial<DevelopmentListItem> = {}): DevelopmentListItem {
  const id = new Types.ObjectId().toHexString();
  return {
    id,
    monitorId: new Types.ObjectId().toHexString(),
    title: 'Trump administration drafting ban on Chinese data center devices, sources say',
    summary: 'The move aims to prevent Chinese firms from stealing data at US facilities.',
    rationale: '',
    whyItMatters: '',
    watchNext: '',
    structuredFact: null,
    type: 'update',
    severity: 'medium',
    noveltyScore: 0,
    confidence: 0,
    evidenceItemIds: [],
    clusterIds: [],
    primaryEvidenceItemId: null,
    alertIds: [],
    gateDecisionId: null,
    shouldNotify: false,
    suppressReason: '',
    stateDelta: { addedFacts: [], changedFacts: [], openQuestions: [], watchNext: [] },
    occurredAt: new Date().toISOString(),
    timelineAt: new Date().toISOString(),
    timePrecision: 'instant',
    lastMeaningfulAt: null,
    updates: [],
    locale: 'en',
    createdAt: null,
    ...overrides,
  };
}

describe('DevelopmentsReadLocalizationService', () => {
  function createService(opts?: {
    cachedRows?: Array<{
      developmentId: Types.ObjectId;
      title: string;
      summary: string;
      sourceHash?: string;
    }>;
    batchById?: Map<string, { id: string; title: string; summary: string }>;
    batchError?: Error;
  }) {
    const find = jest.fn().mockReturnValue({
      select: () => ({
        lean: () => ({
          exec: async () => opts?.cachedRows ?? [],
        }),
      }),
    });
    const bulkWrite = jest.fn().mockResolvedValue(undefined);
    const translateTitleSummaryBatch = opts?.batchError
      ? jest.fn().mockRejectedValue(opts.batchError)
      : jest.fn().mockImplementation(
          async (items: Array<{ id: string; title?: string; summary?: string }>) => {
            const byId =
              opts?.batchById ??
              new Map(
                items.map((it) => [
                  it.id,
                  {
                    id: it.id,
                    // Long enough to avoid translation-completeness ultra-short rejection
                    title: `译-${it.id.slice(-4)}：完整标题用于本地化单测`,
                    summary: `摘要-${it.id.slice(-4)}：这是一条足够完整的中文摘要，用于通过译文完整性校验并写入缓存。`,
                  },
                ]),
              );
            return { byId, locale: 'zh-CN', model: 'm' };
          },
        );

    const service = new DevelopmentsReadLocalizationService(
      { find, bulkWrite } as never,
      { translateTitleSummaryBatch } as never,
      { createLogger: () => ({ warn: jest.fn(), log: jest.fn(), debug: jest.fn() }) } as never,
    );
    return { service, find, bulkWrite, translateTitleSummaryBatch };
  }

  it('skips LLM when text already looks like locale even with brand-heavy title', async () => {
    const { service, translateTitleSummaryBatch, find } = createService();
    const item = baseItem({
      title: 'Z.ai发布320B参数GLM-5.3-Flash模型',
      summary: '智谱发布新模型并强调推理与编程场景的成本优势，已在开放平台上线。',
      locale: 'zh-CN',
    });
    const [out] = await service.localizeDevelopments([item], 'zh-CN');
    expect(out.title).toBe(item.title);
    expect(out.summary).toBe(item.summary);
    expect(translateTitleSummaryBatch).not.toHaveBeenCalled();
    expect(find).not.toHaveBeenCalled();
  });

  it('still translates English body falsely tagged as zh-CN', async () => {
    const { service, translateTitleSummaryBatch } = createService();
    const item = baseItem({
      title:
        'Warren, Coons letter demands preservation of all Nvidia export and intelligence files',
      summary:
        'Senators formally requested the Trump administration to preserve all documents tied to Nvidia chip exports to China.',
      locale: 'zh-CN',
    });
    const [out] = await service.localizeDevelopments([item], 'zh-CN');
    expect(out.title).toBe(`译-${item.id.slice(-4)}：完整标题用于本地化单测`);
    expect(translateTitleSummaryBatch).toHaveBeenCalledTimes(1);
  });

  it('skips LLM when Chinese body is tagged with zh alias', async () => {
    const { service, translateTitleSummaryBatch } = createService();
    const item = baseItem({
      title: 'Z.ai发布320B参数GLM-5.3-Flash模型',
      summary: '智谱发布新模型并强调推理与编程场景的成本优势，已在开放平台上线。',
      locale: 'zh',
    });
    const [out] = await service.localizeDevelopments([item], 'zh-CN');
    expect(out.title).toBe(item.title);
    expect(translateTitleSummaryBatch).not.toHaveBeenCalled();
  });

  it('still translates when stored locale differs from the user locale', async () => {
    const { service, translateTitleSummaryBatch } = createService();
    const item = baseItem({
      title: 'Z.ai launches 320B GLM-5.3-Flash model for coding workloads',
      summary:
        'The lab released a new model emphasizing reasoning and coding cost efficiency on its open platform.',
      locale: 'en',
    });
    const [out] = await service.localizeDevelopments([item], 'zh-CN');
    expect(out.title).toBe(`译-${item.id.slice(-4)}：完整标题用于本地化单测`);
    expect(translateTitleSummaryBatch).toHaveBeenCalledTimes(1);
  });

  it('does not treat an empty stored locale as matching the user fallback locale', async () => {
    const { service, translateTitleSummaryBatch } = createService();
    const item = baseItem({
      title: '智谱发布新模型并强调推理与编程场景的成本优势',
      summary: '此次更新覆盖旗舰与轻量型号并强调成本优势与开放平台接入。',
      locale: '',
    });
    const [out] = await service.localizeDevelopments([item], 'en');
    expect(out.title).toBe(`译-${item.id.slice(-4)}：完整标题用于本地化单测`);
    expect(translateTitleSummaryBatch).toHaveBeenCalledTimes(1);
  });

  it('skips LLM when text already looks like locale', async () => {
    const { service, translateTitleSummaryBatch, find } = createService();
    const item = baseItem({
      title: '谷歌发布三款新 AI 模型并提升整体性能表现',
      summary: '此次更新覆盖旗舰与轻量型号并强调成本优势',
      locale: 'zh-CN',
    });
    const [out] = await service.localizeDevelopments([item], 'zh-CN');
    expect(out.title).toContain('谷歌');
    expect(translateTitleSummaryBatch).not.toHaveBeenCalled();
    expect(find).not.toHaveBeenCalled();
  });

  it('uses cached translation without LLM', async () => {
    const item = baseItem();
    const { service, translateTitleSummaryBatch } = createService({
      cachedRows: [
        {
          developmentId: new Types.ObjectId(item.id),
          title: '特朗普政府据称正起草数据中心设备禁令',
          summary: '此举旨在防止中国企业在美国设施窃取数据，属于一项新的政策动向。',
          sourceHash: hashDevelopmentSourceText(item.title, item.summary),
        },
      ],
    });
    const [out] = await service.localizeDevelopments([item], 'zh-CN');
    expect(out.title).toBe('特朗普政府据称正起草数据中心设备禁令');
    expect(out.summary).toBe('此举旨在防止中国企业在美国设施窃取数据，属于一项新的政策动向。');
    expect(translateTitleSummaryBatch).not.toHaveBeenCalled();
  });

  it('batches uncached items into one LLM call and writes cache', async () => {
    const a = baseItem();
    const b = baseItem({
      title: 'Another English headline about policy changes today',
      summary: 'Details about the second development for batching.',
    });
    const { service, translateTitleSummaryBatch, bulkWrite } = createService();
    const out = await service.localizeDevelopments([a, b], 'zh-CN');
    expect(translateTitleSummaryBatch).toHaveBeenCalledTimes(1);
    expect(translateTitleSummaryBatch.mock.calls[0][0]).toHaveLength(2);
    expect(out[0].title).toBe(`译-${a.id.slice(-4)}：完整标题用于本地化单测`);
    expect(out[1].title).toBe(`译-${b.id.slice(-4)}：完整标题用于本地化单测`);
    expect(bulkWrite).toHaveBeenCalled();
  });

  it('falls back to source text when batch translation fails', async () => {
    const item = baseItem();
    const { service } = createService({ batchError: new Error('llm_down') });
    const [out] = await service.localizeDevelopments([item], 'zh-CN');
    expect(out.title).toBe(item.title);
    expect(out.summary).toBe(item.summary);
  });

  it('only sends cache misses to the batch LLM', async () => {
    const cached = baseItem();
    const miss = baseItem({
      title: 'Fresh English headline needing translation for readers',
      summary: 'This item is not in the translation cache yet.',
    });
    const { service, translateTitleSummaryBatch } = createService({
      cachedRows: [
        {
          developmentId: new Types.ObjectId(cached.id),
          title: '已缓存的完整中文标题',
          summary: '已缓存的完整中文摘要，内容足够通过完整性校验。',
          sourceHash: hashDevelopmentSourceText(cached.title, cached.summary),
        },
      ],
    });
    const out = await service.localizeDevelopments([cached, miss], 'zh-CN');
    expect(out[0].title).toBe('已缓存的完整中文标题');
    expect(translateTitleSummaryBatch).toHaveBeenCalledTimes(1);
    expect(translateTitleSummaryBatch.mock.calls[0][0]).toEqual([
      expect.objectContaining({ id: miss.id }),
    ]);
  });

  it('treats missing sourceHash as stale and retranslates', async () => {
    const item = baseItem();
    const { service, translateTitleSummaryBatch, bulkWrite } = createService({
      cachedRows: [
        {
          developmentId: new Types.ObjectId(item.id),
          title: '旧译文标题足够长以通过校验',
          summary: '旧译文摘要足够长以通过校验。',
        },
      ],
    });
    const [out] = await service.localizeDevelopments([item], 'zh-CN');
    expect(out.title).toBe(`译-${item.id.slice(-4)}：完整标题用于本地化单测`);
    expect(translateTitleSummaryBatch).toHaveBeenCalledTimes(1);
    expect(bulkWrite).toHaveBeenCalled();
    const write = bulkWrite.mock.calls[0][0][0].updateOne.update.$set;
    expect(write.sourceHash).toBe(hashDevelopmentSourceText(item.title, item.summary));
  });

  it('does not call LLM when waitForLlm is false', async () => {
    const item = baseItem();
    const { service, translateTitleSummaryBatch } = createService();
    const [out] = await service.localizeDevelopments([item], 'zh-CN', {}, { waitForLlm: false });
    expect(out.title).toBe(item.title);
    expect(translateTitleSummaryBatch).not.toHaveBeenCalled();
  });

  it('treats mismatched sourceHash as stale and retranslates', async () => {
    const item = baseItem();
    const rewritten = {
      ...item,
      title: 'Gemini 3.7 Flash Now Generally Available in GitHub Copilot',
      summary:
        'Google confirmed that Gemini 3.7 Flash is now generally available and rolling out in GitHub Copilot.',
    };
    const { service, translateTitleSummaryBatch } = createService({
      cachedRows: [
        {
          developmentId: new Types.ObjectId(item.id),
          title: '谷歌推出 Gemini 3.7 Flash，性能显著提升',
          summary: '谷歌正式宣布推出 Gemini 3.7 Flash。',
          sourceHash: hashDevelopmentSourceText(item.title, item.summary),
        },
      ],
    });
    const [out] = await service.localizeDevelopments([rewritten], 'zh-CN');
    expect(out.title).toBe(`译-${item.id.slice(-4)}：完整标题用于本地化单测`);
    expect(translateTitleSummaryBatch).toHaveBeenCalledTimes(1);
  });

  it('skips incomplete cached translation and retranslates', async () => {
    const item = baseItem({
      title: "Trump: Gulf states back continued Iran blockade and new 'Operation Iron Gate'",
      summary:
        "Trump posted that Gulf states agreed to maintain the naval blockade of Iran and a new land-and-sea operation named Operation Iron Gate with additional security commitments across the region.",
    });
    const { service, translateTitleSummaryBatch } = createService({
      cachedRows: [
        {
          developmentId: new Types.ObjectId(item.id),
          title: '特朗普：海湾国家支持继续封锁伊朗及新',
          summary:
            '特朗普在其官方账号上发文称，各方同意维持目前对伊朗的海上封锁，并同意一项他命名为',
          sourceHash: hashDevelopmentSourceText(item.title, item.summary),
        },
      ],
    });
    const [out] = await service.localizeDevelopments([item], 'zh-CN');
    expect(out.title).toBe(`译-${item.id.slice(-4)}：完整标题用于本地化单测`);
    expect(translateTitleSummaryBatch).toHaveBeenCalledTimes(1);
  });
});

