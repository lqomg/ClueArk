import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Types } from 'mongoose';
import { OfficialMonitorsAdminService } from './official-monitors-admin.service';

describe('OfficialMonitorsAdminService.promote/demote', () => {
  const systemUserId = new Types.ObjectId().toString();
  const monitorId = new Types.ObjectId();

  function buildService(overrides: Record<string, unknown> = {}) {
    const doc = {
      _id: monitorId,
      userId: new Types.ObjectId(),
      isOfficial: false,
      pausedAt: null,
      createStatus: 'ready',
      createStep: 'done',
      sourceIds: [new Types.ObjectId()],
      title: 'Trump',
      description: 'old-desc',
      topicPrompt: 'trump',
      titleI18n: {},
      descriptionI18n: {},
      publicCategory: 'other',
      createdAt: new Date('2026-08-01T00:00:00.000Z'),
      updatedAt: new Date('2026-08-01T00:00:00.000Z'),
      save: jest.fn().mockResolvedValue(undefined),
      toObject() {
        return { ...this, save: undefined, toObject: undefined };
      },
      ...overrides,
    };
    const monitorModel = {
      findOne: jest.fn().mockReturnValue({
        exec: jest.fn().mockResolvedValue(doc),
      }),
      find: jest.fn().mockReturnValue({
        sort: jest.fn().mockReturnThis(),
        select: jest.fn().mockReturnThis(),
        limit: jest.fn().mockReturnThis(),
        lean: jest.fn().mockReturnThis(),
        exec: jest.fn().mockResolvedValue([]),
      }),
    };
    const users = {
      ensureSystemUser: jest.fn().mockResolvedValue(systemUserId),
    };
    const subscriptions = {
      subscribe: jest.fn().mockResolvedValue({
        monitorId: String(monitorId),
        userId: 'prev',
        createdAt: new Date(),
        muted: false,
      }),
      countByMonitorIds: jest.fn().mockResolvedValue(new Map([[String(monitorId), 1]])),
      deleteAllForMonitor: jest.fn().mockResolvedValue(2),
    };
    const loggerService = {
      createLogger: () => ({
        debug: jest.fn(),
        warn: jest.fn(),
        log: jest.fn(),
        error: jest.fn(),
      }),
    };
    const service = Object.create(OfficialMonitorsAdminService.prototype) as OfficialMonitorsAdminService;
    Object.assign(service, {
      monitorModel,
      alertModel: { countDocuments: jest.fn(), aggregate: jest.fn() },
      users,
      subscriptions,
      alerts: {
        cloneAlertsForNewOwner: jest.fn().mockResolvedValue({ copied: 3, skipped: 0 }),
      },
      config: { get: () => 'system@clueark.local' },
      logger: loggerService.createLogger(),
    });
    return { service, doc, monitorModel, users, subscriptions, alerts: (service as any).alerts };
  }

  it('promotes ready non-official monitor to system owner', async () => {
    const { service, doc, users, subscriptions, alerts } = buildService();
    const prevOwner = String(doc.userId);
    const item = await service.promote({
      monitorId: String(monitorId),
      publicCategory: 'person' as const,
      titleI18n: { en: 'Trump', 'zh-CN': '特朗普' },
      descriptionI18n: { en: 'Track Trump', 'zh-CN': '跟踪特朗普动态' },
    });
    expect(users.ensureSystemUser).toHaveBeenCalled();
    expect(doc.isOfficial).toBe(true);
    expect(String(doc.userId)).toBe(systemUserId);
    expect(doc.titleI18n).toEqual({ en: 'Trump', 'zh-CN': '特朗普' });
    expect(doc.descriptionI18n).toEqual({
      en: 'Track Trump',
      'zh-CN': '跟踪特朗普动态',
    });
    expect(doc.title).toBe('Trump');
    expect(doc.description).toBe('Track Trump');
    expect(doc.publicCategory).toBe('person');
    expect(doc.save).toHaveBeenCalled();
    expect(subscriptions.subscribe).toHaveBeenCalledWith(String(monitorId), prevOwner);
    expect(alerts.cloneAlertsForNewOwner).toHaveBeenCalledWith(
      String(monitorId),
      prevOwner,
      systemUserId,
    );
    expect(item.id).toBe(String(monitorId));
    expect(item.isOfficial).toBe(true);
    expect(item.subscriberCount).toBe(1);
  });

  it('rejects promote without zh-CN title/description', async () => {
    const { service } = buildService();
    await expect(
      service.promote({
        monitorId: String(monitorId),
        publicCategory: 'person' as const,
        titleI18n: { en: 'Trump' },
        descriptionI18n: { en: 'Track' },
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('does not auto-subscribe when previous owner is already system user', async () => {
    const { service, subscriptions } = buildService({
      userId: new Types.ObjectId(systemUserId),
    });
    await service.promote({
      monitorId: String(monitorId),
      publicCategory: 'person' as const,
      titleI18n: { 'zh-CN': '特朗普' },
      descriptionI18n: { 'zh-CN': '描述' },
    });
    expect(subscriptions.subscribe).not.toHaveBeenCalled();
  });

  it('rolls back promote when auto-subscribe fails', async () => {
    const { service, doc, subscriptions } = buildService();
    const prevOwner = String(doc.userId);
    subscriptions.subscribe.mockRejectedValue(new Error('subscribe_failed'));
    await expect(
      service.promote({
        monitorId: String(monitorId),
        publicCategory: 'person' as const,
        titleI18n: { 'zh-CN': '特朗普' },
        descriptionI18n: { 'zh-CN': '描述' },
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(doc.isOfficial).toBe(false);
    expect(String(doc.userId)).toBe(prevOwner);
    expect(doc.save).toHaveBeenCalledTimes(2);
  });

  it('rejects promote when already official', async () => {
    const { service } = buildService({ isOfficial: true });
    await expect(
      service.promote({
        monitorId: String(monitorId),
        publicCategory: 'person' as const,
        titleI18n: { 'zh-CN': '特朗普' },
        descriptionI18n: { 'zh-CN': '描述' },
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejects promote when not ready', async () => {
    const { service } = buildService({ createStatus: 'processing' });
    await expect(
      service.promote({
        monitorId: String(monitorId),
        publicCategory: 'person' as const,
        titleI18n: { 'zh-CN': '特朗普' },
        descriptionI18n: { 'zh-CN': '描述' },
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('demotes official and clears subscriptions', async () => {
    const { service, doc, subscriptions } = buildService({ isOfficial: true });
    const item = await service.demote(String(monitorId));
    expect(subscriptions.deleteAllForMonitor).toHaveBeenCalledWith(String(monitorId));
    expect(doc.isOfficial).toBe(false);
    expect(item.subscriberCount).toBe(0);
  });

  it('demote 404 when missing', async () => {
    const { service, monitorModel } = buildService();
    monitorModel.findOne.mockReturnValue({ exec: jest.fn().mockResolvedValue(null) });
    await expect(service.demote(String(monitorId))).rejects.toBeInstanceOf(NotFoundException);
  });

  const TRANSLATED: Record<string, string> = {
    en: 'Trump latest updates tracking',
    'zh-CN': '特朗普最新动态追踪',
    ja: 'トランプ最新動向の追跡',
    ko: '트럼프 최신 동향 추적',
  };

  it('promote auto-fills missing locale slots before save', async () => {
    const { service, doc } = buildService();
    (service as unknown as { translations: unknown }).translations = {
      translatePlainText: jest.fn(async (_source: string, locale: string) => ({
        text: TRANSLATED[locale] ?? _source,
      })),
    };
    await service.promote({
      monitorId: String(monitorId),
      publicCategory: 'person' as const,
      titleI18n: { 'zh-CN': '特朗普最新动态追踪' },
      descriptionI18n: { 'zh-CN': '持续跟踪特朗普的公开发言与政策表态' },
    });
    const titleI18n = doc.titleI18n as unknown as Record<string, string>;
    expect(titleI18n['zh-CN']).toBe('特朗普最新动态追踪');
    expect(titleI18n.en).toBeTruthy();
    expect(titleI18n.ja).toBeTruthy();
    expect(titleI18n.ko).toBeTruthy();
    expect(doc.isOfficial).toBe(true);
  });

  it('promote still succeeds when translation service fails (fallback copy kept)', async () => {
    const { service, doc } = buildService();
    (service as unknown as { translations: unknown }).translations = {
      translatePlainText: jest.fn(async () => {
        throw new Error('llm_unavailable');
      }),
    };
    await service.promote({
      monitorId: String(monitorId),
      publicCategory: 'person' as const,
      titleI18n: { 'zh-CN': '特朗普最新动态追踪' },
      descriptionI18n: { 'zh-CN': '持续跟踪特朗普的公开发言与政策表态' },
    });
    expect(doc.isOfficial).toBe(true);
    // When all translations fail, keep slots: zh-CN source + en from monitor title seed
    expect(doc.titleI18n).toEqual({ en: 'Trump', 'zh-CN': '特朗普最新动态追踪' });
  });

  it('backfillI18n fills missing slots for stock officials and skips complete ones', async () => {
    const { service, monitorModel } = buildService();
    (service as unknown as { translations: unknown }).translations = {
      translatePlainText: jest.fn(async (_source: string, locale: string) => ({
        text: TRANSLATED[locale] ?? _source,
      })),
    };
    const rows = [
      {
        _id: new Types.ObjectId(),
        title: '特朗普最新动态追踪',
        description: '持续跟踪特朗普的公开发言与政策表态',
        titleI18n: { 'zh-CN': '特朗普最新动态追踪' },
        descriptionI18n: { 'zh-CN': '持续跟踪特朗普的公开发言与政策表态' },
      },
      {
        _id: new Types.ObjectId(),
        title: 'Trump latest updates tracking',
        description: 'Track Trump public remarks and policy statements',
        titleI18n: { ...TRANSLATED },
        descriptionI18n: { ...TRANSLATED },
      },
    ];
    monitorModel.find = jest.fn().mockReturnValue({
      select: jest.fn().mockReturnThis(),
      lean: jest.fn().mockReturnThis(),
      exec: jest.fn().mockResolvedValue(rows),
    }) as never;
    const model = monitorModel as unknown as { updateOne: jest.Mock };
    model.updateOne = jest.fn().mockResolvedValue({ modifiedCount: 1 });

    const result = await service.backfillI18n();
    expect(result).toEqual({ scanned: 2, updated: 1, unchanged: 1 });
    expect(model.updateOne).toHaveBeenCalledTimes(1);
    const setArg = model.updateOne.mock.calls[0][1].$set;
    expect(setArg.titleI18n.en).toBeTruthy();
    expect(setArg.titleI18n.ja).toBeTruthy();
    expect(setArg.titleI18n.ko).toBeTruthy();
  });
});
