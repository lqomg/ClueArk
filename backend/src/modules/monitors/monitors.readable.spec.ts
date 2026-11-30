jest.mock('bcrypt', () => ({
  hash: jest.fn(),
  compare: jest.fn(),
  genSalt: jest.fn(),
}));

import { NotFoundException } from '@nestjs/common';
import { Types } from 'mongoose';
import { serializeMonitorPublic } from './monitor.serialize';
import { MonitorsService } from './monitors.service';

describe('MonitorsService.loadReadableMonitor', () => {
  const ownerId = new Types.ObjectId().toHexString();
  const viewerId = new Types.ObjectId().toHexString();
  const monitorId = new Types.ObjectId().toHexString();

  function buildService(opts: { doc?: Record<string, unknown> | null }) {
    const findOne = jest.fn().mockImplementation((_filter: Record<string, unknown>) => {
      return {
        exec: async () => opts.doc ?? null,
      };
    });
    const service = Object.create(MonitorsService.prototype) as MonitorsService;
    Object.assign(service, {
      monitorModel: { findOne },
    });
    return { service, findOne };
  }

  async function loadReadable(
    service: MonitorsService,
    mid: string,
    uid?: string | null,
  ): Promise<unknown> {
    return (
      service as unknown as {
        loadReadableMonitor: (monitorId: string, userId?: string | null) => Promise<unknown>;
      }
    ).loadReadableMonitor(mid, uid);
  }

  it('allows owner to read their own monitor', async () => {
    const owned = { _id: monitorId, userId: ownerId, isOfficial: false };
    const { service } = buildService({ doc: owned });
    await expect(loadReadable(service, monitorId, ownerId)).resolves.toBe(owned);
  });

  it('allows guest to read any undeleted monitor by id (privacy A)', async () => {
    const privateDoc = { _id: monitorId, userId: ownerId, isOfficial: false };
    const { service, findOne } = buildService({ doc: privateDoc });
    await expect(loadReadable(service, monitorId, null)).resolves.toBe(privateDoc);
    expect(findOne).toHaveBeenCalledWith({
      _id: expect.any(Types.ObjectId),
      deletedAt: null,
    });
  });

  it('allows viewing an official monitor without a subscription', async () => {
    const official = { _id: monitorId, userId: ownerId, isOfficial: true };
    const { service } = buildService({ doc: official });
    await expect(loadReadable(service, monitorId, viewerId)).resolves.toBe(official);
  });

  it('rejects soft-deleted monitors', async () => {
    const { service } = buildService({ doc: null });
    await expect(loadReadable(service, monitorId, viewerId)).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });
});

describe('MonitorsService.getOne non-owner redaction', () => {
  it('sets isOwner and redacts private fields for non-owner', async () => {
    const ownerId = new Types.ObjectId().toHexString();
    const viewerId = new Types.ObjectId().toHexString();
    const monitorId = new Types.ObjectId().toHexString();
    const doc = {
      _id: monitorId,
      userId: ownerId,
      title: 'Secret topic',
      description: 'd',
      topicPrompt: 't',
      sourceIds: [],
      isOfficial: false,
      createStatus: 'ready',
      createStep: 'done',
      judge: { quoteMaxLength: 4000, criteriaPrompt: 'private' },
      criteriaPromptDefault: 'default private',
      semanticFacets: [{ key: 'k', label: 'L', queryText: 'q' }],
      emailOnDevelopmentUpdate: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    const service = Object.create(MonitorsService.prototype) as MonitorsService;
    Object.assign(service, {
      monitorModel: {
        findOne: jest.fn().mockReturnValue({ exec: async () => doc }),
      },
      sourceModel: {
        find: jest.fn().mockReturnValue({
          select: jest.fn().mockReturnThis(),
          lean: jest.fn().mockReturnThis(),
          exec: jest.fn().mockResolvedValue([]),
        }),
      },
      storage: { isEnabled: () => false, publicUrl: () => null },
      logger: { debug: jest.fn(), warn: jest.fn(), log: jest.fn(), error: jest.fn() },
      serializeMonitor: (d: unknown) => serializeMonitorPublic(d as never, 0.45),
      loadBoundSourceChips: async () => [],
      platform: () => ({ app: { defaultLocale: 'en' } }),
      defaultMinCosine: () => 0.45,
      userPreferences: { getLocaleOrDefault: jest.fn() },
      subscriptions: { getSubscription: jest.fn() },
      gateDecisions: {
        latestCreatedAtForMonitors: jest.fn().mockResolvedValue(null),
        countByAction: jest.fn().mockResolvedValue({ drop: 0, reviewed: 0, total: 0 }),
      },
      maxSourcePatrolAt: jest.fn().mockResolvedValue(null),
    });

    const result = await service.getOne(monitorId, viewerId);
    expect(result.isOwner).toBe(false);
    expect(result.judge.criteriaPrompt).toBe('');
    expect(result.criteriaPromptDefault).toBe('');
    expect(result.semanticFacets).toEqual([]);
    expect(result.emailOnDevelopmentUpdate).toBe(false);

    const asOwner = await service.getOne(monitorId, ownerId);
    expect(asOwner.isOwner).toBe(true);
    expect(asOwner.judge.criteriaPrompt).toBe('private');
  });
});
