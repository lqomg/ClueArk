import { Types } from 'mongoose';
import {
  DevelopmentsLocalizeJobService,
  developmentNeedsLocale,
} from './developments-localize-job.service';
import { hashDevelopmentSourceText } from './developments-read-localization.service';

describe('developmentNeedsLocale', () => {
  it('detects English text needing zh-CN', () => {
    expect(
      developmentNeedsLocale(
        'Trump administration drafting ban on Chinese data center devices',
        'The move aims to prevent Chinese firms from stealing data at US facilities.',
        'zh-CN',
      ),
    ).toBe(true);
  });

  it('skips text that already looks like the target locale', () => {
    expect(
      developmentNeedsLocale(
        '谷歌发布三款新 AI 模型并提升整体性能表现',
        '此次更新覆盖旗舰与轻量型号并强调成本优势',
        'zh-CN',
      ),
    ).toBe(false);
  });
});

describe('DevelopmentsLocalizeJobService', () => {
  const monitorId = new Types.ObjectId().toHexString();
  const developmentId = new Types.ObjectId().toHexString();

  function createService(listByIdsImpl?: jest.Mock) {
    const enqueueLocalizeDevelopments = jest.fn().mockResolvedValue({ jobId: 'j1', skipped: false });
    const localizeDevelopments = jest.fn().mockImplementation(async (items: Array<{ title: string }>) =>
      items.map((it) => ({ ...it, title: `译-${it.title.slice(0, 4)}` })),
    );
    const listByIds =
      listByIdsImpl ??
      jest.fn().mockResolvedValue([
        {
          id: developmentId,
          title: 'English headline about a policy change today',
          summary: 'More English details for the development card.',
        },
      ]);
    const loggerService = {
      createLogger: () => ({
        log: jest.fn(),
        warn: jest.fn(),
        error: jest.fn(),
        debug: jest.fn(),
      }),
    };
    const service = new DevelopmentsLocalizeJobService(
      { enqueueLocalizeDevelopments } as never,
      { getLocaleOrDefault: jest.fn() } as never,
      { listByIds, listForMonitor: jest.fn() } as never,
      { localizeDevelopments } as never,
      loggerService as never,
    );
    return { service, enqueueLocalizeDevelopments, localizeDevelopments, listByIds };
  }

  it('enqueues one multi-locale job with sourceHash for official developments', async () => {
    const { service, enqueueLocalizeDevelopments } = createService();
    const title = '谷歌发布三款新 AI 模型并提升整体性能表现';
    const summary = '此次更新覆盖旗舰与轻量型号并强调成本优势';
    await service.enqueueForDevelopment({
      monitorId,
      developmentId,
      title,
      summary,
    });
    expect(enqueueLocalizeDevelopments).toHaveBeenCalledTimes(1);
    expect(enqueueLocalizeDevelopments).toHaveBeenCalledWith(
      monitorId,
      ['en', 'ja', 'ko'],
      expect.objectContaining({
        developmentIds: [developmentId],
        sourceHash: hashDevelopmentSourceText(title, summary),
      }),
    );
  });

  it('enqueues per-development viewer-locale jobs with sourceHash', async () => {
    const { service, enqueueLocalizeDevelopments } = createService();
    const otherMonitor = new Types.ObjectId().toHexString();
    const otherDev = new Types.ObjectId().toHexString();
    const zhTitle = '谷歌发布三款新 AI 模型并提升整体性能表现';
    const zhSummary = '此次更新覆盖旗舰与轻量型号并强调成本优势';
    const enTitle = 'OpenAI ships a new image model with clear English summary text';
    const enSummary = 'The release expands API access for developers worldwide today.';
    await service.enqueueMissingForViewer(
      [
        {
          id: developmentId,
          monitorId,
          title: zhTitle,
          summary: zhSummary,
        },
        {
          id: otherDev,
          monitorId: otherMonitor,
          title: enTitle,
          summary: enSummary,
        },
      ],
      'en',
    );
    expect(enqueueLocalizeDevelopments).toHaveBeenCalledTimes(1);
    expect(enqueueLocalizeDevelopments).toHaveBeenCalledWith(
      monitorId,
      ['en'],
      expect.objectContaining({
        developmentIds: [developmentId],
        sourceHash: hashDevelopmentSourceText(zhTitle, zhSummary),
        trigger: 'api',
      }),
    );
  });

  it('translates listed developments in the job worker', async () => {
    const { service, localizeDevelopments, listByIds } = createService();
    const result = await service.runFromJob({
      monitorId,
      locale: 'zh-CN',
      developmentIds: [developmentId],
    });
    expect(listByIds).toHaveBeenCalledWith(monitorId, [developmentId]);
    expect(localizeDevelopments).toHaveBeenCalledWith(
      expect.any(Array),
      'zh-CN',
      { monitorId, invocationContext: 'job' },
      { waitForLlm: true },
    );
    expect(result).toEqual(
      expect.objectContaining({
        monitorId,
        locale: 'zh-CN',
        locales: ['zh-CN'],
        scanned: 1,
        translated: 1,
        driftedRequeued: 0,
      }),
    );
  });

  it('runs all target locales inside one job', async () => {
    const { service, localizeDevelopments } = createService();
    const result = await service.runFromJob({
      monitorId,
      locales: ['zh-CN', 'ja'],
      developmentIds: [developmentId],
    });
    expect(localizeDevelopments).toHaveBeenCalledTimes(2);
    expect(result).toEqual(
      expect.objectContaining({
        monitorId,
        locales: ['zh-CN', 'ja'],
        translated: 2,
        byLocale: {
          'zh-CN': { scanned: 1, translated: 1 },
          ja: { scanned: 1, translated: 1 },
        },
      }),
    );
  });

  it('requeues when source text drifts during localization', async () => {
    const titleV1 = 'English headline about a policy change today';
    const summaryV1 = 'More English details for the development card.';
    const titleV2 = 'English headline rewritten after attach with new facts today';
    const summaryV2 = 'Updated English details reflecting the latest evidence item.';
    const listByIds = jest
      .fn()
      .mockResolvedValueOnce([
        { id: developmentId, title: titleV1, summary: summaryV1 },
      ])
      .mockResolvedValueOnce([
        { id: developmentId, title: titleV2, summary: summaryV2 },
      ]);
    const { service, enqueueLocalizeDevelopments } = createService(listByIds);

    const result = await service.runFromJob({
      monitorId,
      locales: ['zh-CN', 'ja'],
      developmentIds: [developmentId],
    });

    expect(result).toEqual(expect.objectContaining({ driftedRequeued: 1 }));
    expect(enqueueLocalizeDevelopments).toHaveBeenCalledWith(
      monitorId,
      ['zh-CN', 'ja'],
      expect.objectContaining({
        developmentIds: [developmentId],
        sourceHash: hashDevelopmentSourceText(titleV2, summaryV2),
        trigger: 'intel',
      }),
    );
  });
});
