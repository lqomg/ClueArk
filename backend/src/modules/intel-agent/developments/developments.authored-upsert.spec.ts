import { Types } from 'mongoose';
import { DevelopmentsService } from './developments.service';

describe('DevelopmentsService.upsertAuthoredByScope', () => {
  const monitorId = '507f1f77bcf86cd799439012';
  const userId = '507f1f77bcf86cd799439013';
  const feedItemId = '507f1f77bcf86cd799439011';
  const occurredAt = new Date('2026-08-20T10:00:00.000Z');

  const baseDev = {
    monitorId,
    rationale: '',
    type: 'update' as const,
    noveltyScore: 0.5,
    confidence: 0.5,
    clusterIds: [] as string[],
    alertIds: [] as string[],
    gateDecisionId: null as string | null,
    shouldNotify: false,
    suppressReason: '',
    stateDelta: { addedFacts: [], changedFacts: [], openQuestions: [], watchNext: [] },
    occurredAt: occurredAt.toISOString(),
    timelineAt: occurredAt.toISOString(),
    timePrecision: 'instant' as const,
    updates: [] as Array<{ at: string; feedItemId: string | null; title: string }>,
    locale: 'zh-CN',
    createdAt: null as string | null,
    whyItMatters: '',
    watchNext: '',
    structuredFact: null as Record<string, unknown> | null,
  };

  it('creates when no merge candidate exists', async () => {
    const upsertResult = {
      development: {
        ...baseDev,
        id: 'dev-new',
        title: '新进展',
        summary: '状态变化',
        severity: 'high' as const,
        evidenceItemIds: [feedItemId],
        primaryEvidenceItemId: feedItemId,
        lastMeaningfulAt: occurredAt.toISOString(),
      },
      created: true,
    };
    const svc = Object.create(DevelopmentsService.prototype) as DevelopmentsService;
    jest.spyOn(svc, 'findMergeCandidate').mockResolvedValue(null);
    jest.spyOn(svc, 'upsertByScope').mockResolvedValue(upsertResult);

    const out = await svc.upsertAuthoredByScope({
      monitorId,
      userId,
      title: '新进展',
      summary: '状态变化',
      severity: 'high',
      evidenceItemIds: [feedItemId],
      primaryEvidenceItemId: feedItemId,
      mergeScopeKey: feedItemId,
      occurredAt,
      mergeMode: 'upsert_text',
    });

    expect(out.created).toBe(true);
    expect(out.textChanged).toBe(true);
    expect(svc.upsertByScope).toHaveBeenCalledWith(
      expect.objectContaining({
        title: '新进展',
        summary: '状态变化',
        lastMeaningfulAt: occurredAt,
      }),
    );
    const createArg = (svc.upsertByScope as jest.Mock).mock.calls[0][0] as {
      lastMeaningfulAt: Date;
      updates: Array<{ at: Date; feedItemId: Types.ObjectId | null; title: string }>;
    };
    expect(createArg.updates).toHaveLength(1);
    expect(createArg.updates[0].at).toEqual(occurredAt);
    expect(String(createArg.updates[0].feedItemId)).toBe(feedItemId);
    expect(createArg.updates[0].title).toBe('新进展');
  });

  it('updates text on upsert_text merge and reports textChanged', async () => {
    const existing = {
      ...baseDev,
      id: 'dev-1',
      title: '旧标题',
      summary: '旧摘要',
      severity: 'medium' as const,
      evidenceItemIds: [] as string[],
      primaryEvidenceItemId: null as string | null,
      lastMeaningfulAt: null as string | null,
    };
    const merged = { ...existing, title: '新标题', summary: '新摘要', severity: 'high' as const };
    const svc = Object.create(DevelopmentsService.prototype) as DevelopmentsService;
    jest.spyOn(svc, 'findMergeCandidate').mockResolvedValue(existing);
    jest.spyOn(svc, 'merge').mockResolvedValue(merged);

    const out = await svc.upsertAuthoredByScope({
      monitorId,
      userId,
      title: '新标题',
      summary: '新摘要',
      severity: 'high',
      evidenceItemIds: [feedItemId],
      primaryEvidenceItemId: feedItemId,
      mergeScopeKey: 'cluster-1',
      occurredAt,
      mergeMode: 'upsert_text',
    });

    expect(out.created).toBe(false);
    expect(out.textChanged).toBe(true);
    expect(svc.merge).toHaveBeenCalledWith(
      'dev-1',
      monitorId,
      expect.objectContaining({
        title: '新标题',
        summary: '新摘要',
        severity: 'high',
        recordMeaningfulUpdate: true,
      }),
    );
    const mergeArg = (svc.merge as jest.Mock).mock.calls[0][2] as {
      recordMeaningfulUpdate?: boolean;
      meaningfulBeat?: { at: Date; feedItemId: Types.ObjectId | null; title: string };
    };
    expect(mergeArg.recordMeaningfulUpdate).toBe(true);
    expect(mergeArg.meaningfulBeat).toBeDefined();
    expect(mergeArg.meaningfulBeat?.at).toEqual(occurredAt);
    expect(String(mergeArg.meaningfulBeat?.feedItemId)).toBe(feedItemId);
    expect(mergeArg.meaningfulBeat?.title).toBe('新标题');
  });

  it('evidence_only does not pass title/summary to merge', async () => {
    const existing = {
      ...baseDev,
      id: 'dev-1',
      title: '旧标题',
      summary: '旧摘要',
      severity: 'medium' as const,
      evidenceItemIds: [] as string[],
      primaryEvidenceItemId: null as string | null,
      lastMeaningfulAt: null as string | null,
    };
    const svc = Object.create(DevelopmentsService.prototype) as DevelopmentsService;
    jest.spyOn(svc, 'findMergeCandidate').mockResolvedValue(existing);
    jest.spyOn(svc, 'merge').mockResolvedValue(existing);

    const out = await svc.upsertAuthoredByScope({
      monitorId,
      userId,
      title: '应被忽略',
      summary: '应被忽略',
      evidenceItemIds: [feedItemId],
      mergeScopeKey: 'cluster-1',
      occurredAt,
      mergeMode: 'evidence_only',
    });

    expect(out.textChanged).toBe(false);
    const mergeArg = (svc.merge as jest.Mock).mock.calls[0][2] as Record<string, unknown>;
    expect(mergeArg.title).toBeUndefined();
    expect(mergeArg.summary).toBeUndefined();
    expect(mergeArg.evidenceItemIds).toEqual([feedItemId]);
    expect(mergeArg.recordMeaningfulUpdate).toBeFalsy();
    expect(mergeArg.meaningfulBeat).toBeUndefined();
  });

  it('does not record meaningful update when upsert_text text is unchanged', async () => {
    const existing = {
      ...baseDev,
      id: 'dev-1',
      title: '同标题',
      summary: '同摘要',
      severity: 'medium' as const,
      evidenceItemIds: [] as string[],
      primaryEvidenceItemId: null as string | null,
      lastMeaningfulAt: null as string | null,
    };
    const svc = Object.create(DevelopmentsService.prototype) as DevelopmentsService;
    jest.spyOn(svc, 'findMergeCandidate').mockResolvedValue(existing);
    jest.spyOn(svc, 'merge').mockResolvedValue(existing);

    const out = await svc.upsertAuthoredByScope({
      monitorId,
      userId,
      title: '同标题',
      summary: '同摘要',
      evidenceItemIds: [feedItemId],
      primaryEvidenceItemId: feedItemId,
      mergeScopeKey: 'cluster-1',
      occurredAt,
      mergeMode: 'upsert_text',
    });

    expect(out.created).toBe(false);
    expect(out.textChanged).toBe(false);
    const mergeArg = (svc.merge as jest.Mock).mock.calls[0][2] as Record<string, unknown>;
    expect(mergeArg.recordMeaningfulUpdate).toBeFalsy();
    expect(mergeArg.meaningfulBeat).toBeUndefined();
  });

  it('auto-heals monitor from empty / insufficient_evidence to ready / watching on upsertByScope', async () => {
    const devDoc = {
      _id: new Types.ObjectId(),
      monitorId: new Types.ObjectId(monitorId),
      title: '首条恢复进展',
      summary: '新抓到的实质变化',
      occurredAt,
      timelineAt: occurredAt,
      timePrecision: 'instant',
      evidenceItemIds: [new Types.ObjectId(feedItemId)],
      clusterIds: [],
      alertIds: [],
      locale: 'zh-CN',
      updates: [],
    };
    const developmentModel = {
      findOneAndUpdate: jest.fn().mockReturnValue({
        exec: jest.fn().mockResolvedValue({
          value: devDoc,
          lastErrorObject: { updatedExisting: false },
        }),
      }),
    };
    const monitorModel = {
      updateOne: jest.fn().mockReturnValue({
        exec: jest.fn().mockResolvedValue({ modifiedCount: 1 }),
      }),
    };
    const svc = new DevelopmentsService(
      developmentModel as never,
      {} as never,
      {} as never,
      undefined,
      undefined,
      undefined,
      monitorModel as never,
    );

    await svc.upsertByScope({
      monitorId,
      userId,
      title: '首条恢复进展',
      summary: '新抓到的实质变化',
      evidenceItemIds: [feedItemId],
      mergeScopeKey: 'bl:ev-1',
      occurredAt,
    });

    expect(monitorModel.updateOne).toHaveBeenCalledWith(
      expect.objectContaining({
        _id: new Types.ObjectId(monitorId),
      }),
      expect.objectContaining({
        $set: expect.objectContaining({
          baselineStatus: 'ready',
          productStatus: 'watching',
        }),
      }),
    );
  });
});
