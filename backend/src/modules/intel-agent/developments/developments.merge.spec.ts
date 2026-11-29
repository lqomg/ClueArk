import { DevelopmentsService } from './developments.service';
import { Types } from 'mongoose';

describe('DevelopmentsService.merge earliest timing', () => {
  function buildService(existing: Record<string, unknown>) {
    const doc: Record<string, unknown> = {
      ...existing,
      evidenceItemIds: [...((existing.evidenceItemIds as unknown[]) ?? [])],
      clusterIds: [...((existing.clusterIds as unknown[]) ?? [])],
      alertIds: [...((existing.alertIds as unknown[]) ?? [])],
      save: jest.fn().mockResolvedValue(undefined),
    };
    const developmentModel = {
      findOne: jest.fn().mockReturnValue({
        select: () => ({
          lean: () => ({
            exec: async () => ({ ...doc }),
          }),
        }),
      }),
      findOneAndUpdate: jest.fn().mockImplementation((_filter, update) => ({
        exec: async () => {
          const set = (update as { $set?: Record<string, unknown> }).$set ?? {};
          for (const [key, value] of Object.entries(set)) {
            doc[key] = value;
          }
          const addToSet = (update as { $addToSet?: Record<string, { $each?: unknown[] }> })
            .$addToSet;
          if (addToSet?.evidenceItemIds?.$each) {
            doc.evidenceItemIds = [
              ...(doc.evidenceItemIds as unknown[]),
              ...addToSet.evidenceItemIds.$each,
            ];
          }
          return doc;
        },
      })),
    };
    const i18n = { t: (k: string) => k };
    const svc = new DevelopmentsService(developmentModel as never, {} as never, i18n as never);
    jest.spyOn(svc, 'serialize').mockImplementation((row) => {
      const r = row as Record<string, unknown>;
      return {
        id: String(r._id ?? 'dev-1'),
        monitorId: String(r.monitorId ?? ''),
        title: String(r.title ?? ''),
        summary: String(r.summary ?? ''),
        rationale: '',
        whyItMatters: '',
        watchNext: '',
        structuredFact: null,
        type: 'update' as const,
        severity: 'medium' as const,
        noveltyScore: 0.5,
        confidence: 0.5,
        evidenceItemIds: [],
        clusterIds: [],
        primaryEvidenceItemId: r.primaryEvidenceItemId ? String(r.primaryEvidenceItemId) : null,
        alertIds: [],
        gateDecisionId: null,
        shouldNotify: false,
        suppressReason: '',
        stateDelta: { addedFacts: [], changedFacts: [], openQuestions: [], watchNext: [] },
        occurredAt: (r.occurredAt as Date).toISOString(),
        timelineAt: (r.timelineAt as Date).toISOString(),
        timePrecision: r.timePrecision === 'day' ? 'day' : 'instant',
        lastMeaningfulAt: r.lastMeaningfulAt
          ? (r.lastMeaningfulAt as Date).toISOString()
          : null,
        updates: [],
        locale: 'zh-CN',
        createdAt: null,
      };
    });
    return { svc, doc, developmentModel };
  }

  const monitorId = '507f1f77bcf86cd799439012';
  const developmentId = '507f1f77bcf86cd799439014';
  const earlyId = '507f1f77bcf86cd799439015';
  const lateId = '507f1f77bcf86cd799439016';

  it('rewinds timeline/occurred to earlier evidence and replaces primary', async () => {
    const late = new Date('2026-07-21T20:13:00.000Z');
    const early = new Date('2026-07-21T20:05:00.000Z');
    const { svc, doc } = buildService({
      _id: developmentId,
      monitorId,
      title: 'HF incident',
      summary: 'late report',
      occurredAt: late,
      timelineAt: late,
      timePrecision: 'instant',
      primaryEvidenceItemId: lateId,
      evidenceItemIds: [],
      clusterIds: [],
      alertIds: [],
    });

    const merged = await svc.merge(developmentId, monitorId, {
      title: 'HF incident',
      summary: 'earlier report',
      evidenceItemIds: [earlyId],
      primaryEvidenceItemId: earlyId,
      evidencePublishedAt: early,
      timePrecision: 'instant',
    });

    expect((doc.occurredAt as Date).toISOString()).toBe(early.toISOString());
    expect((doc.timelineAt as Date).toISOString()).toBe(early.toISOString());
    expect(String(doc.primaryEvidenceItemId)).toBe(earlyId);
    expect(merged?.timelineAt).toBe(early.toISOString());
  });

  it('does not push timeline forward or replace primary with later evidence', async () => {
    const early = new Date('2026-07-21T20:05:00.000Z');
    const late = new Date('2026-07-21T20:13:00.000Z');
    const { svc, doc } = buildService({
      _id: developmentId,
      monitorId,
      title: 'HF incident',
      summary: 'first',
      occurredAt: early,
      timelineAt: early,
      timePrecision: 'instant',
      primaryEvidenceItemId: earlyId,
      evidenceItemIds: [],
      clusterIds: [],
      alertIds: [],
    });

    await svc.merge(developmentId, monitorId, {
      title: 'HF incident updated',
      summary: 'later reprint',
      evidenceItemIds: [lateId],
      primaryEvidenceItemId: lateId,
      evidencePublishedAt: late,
      timePrecision: 'instant',
    });

    expect((doc.occurredAt as Date).toISOString()).toBe(early.toISOString());
    expect((doc.timelineAt as Date).toISOString()).toBe(early.toISOString());
    expect(String(doc.primaryEvidenceItemId)).toBe(earlyId);
  });

  it('does not let day precision midnight crush existing instant', async () => {
    const instant = new Date('2026-07-21T14:30:00.000Z');
    const dayMidnight = new Date('2026-07-21T00:00:00.000Z');
    const { svc, doc } = buildService({
      _id: developmentId,
      monitorId,
      title: 'HF',
      summary: 'first',
      occurredAt: instant,
      timelineAt: instant,
      timePrecision: 'instant',
      primaryEvidenceItemId: earlyId,
      evidenceItemIds: [],
      clusterIds: [],
      alertIds: [],
    });

    await svc.merge(developmentId, monitorId, {
      evidenceItemIds: [lateId],
      evidencePublishedAt: dayMidnight,
      timePrecision: 'day',
    });

    expect((doc.occurredAt as Date).toISOString()).toBe(instant.toISOString());
    expect(doc.timePrecision).toBe('instant');
  });

  it('upgrades day to instant when instant evidence arrives', async () => {
    const dayMidnight = new Date('2026-07-21T00:00:00.000Z');
    const instant = new Date('2026-07-21T14:30:00.000Z');
    const { svc, doc } = buildService({
      _id: developmentId,
      monitorId,
      title: 'HF',
      summary: 'first',
      occurredAt: dayMidnight,
      timelineAt: dayMidnight,
      timePrecision: 'day',
      primaryEvidenceItemId: earlyId,
      evidenceItemIds: [],
      clusterIds: [],
      alertIds: [],
    });

    await svc.merge(developmentId, monitorId, {
      evidenceItemIds: [lateId],
      evidencePublishedAt: instant,
      timePrecision: 'instant',
    });

    expect((doc.occurredAt as Date).toISOString()).toBe(instant.toISOString());
    expect(doc.timePrecision).toBe('instant');
  });

  it('updates lastMeaningfulAt only on meaningful text change', async () => {
    const early = new Date('2026-07-21T20:05:00.000Z');
    const activity = new Date('2026-07-22T10:00:00.000Z');
    const { svc, doc } = buildService({
      _id: developmentId,
      monitorId,
      title: 'HF',
      summary: 'first',
      occurredAt: early,
      timelineAt: early,
      timePrecision: 'instant',
      lastMeaningfulAt: early,
      primaryEvidenceItemId: earlyId,
      evidenceItemIds: [],
      clusterIds: [],
      alertIds: [],
    });

    await svc.merge(developmentId, monitorId, {
      evidenceItemIds: [lateId],
      evidencePublishedAt: activity,
      timePrecision: 'instant',
    });
    expect(doc.lastMeaningfulAt).toEqual(early);

    await svc.merge(developmentId, monitorId, {
      title: 'HF updated',
      summary: 'changed',
      evidenceItemIds: [lateId],
      evidencePublishedAt: activity,
      timePrecision: 'instant',
      recordMeaningfulUpdate: true,
      meaningfulBeat: {
        at: activity,
        feedItemId: new Types.ObjectId(lateId),
        title: 'HF updated',
      },
    });
    expect(doc.lastMeaningfulAt).toEqual(activity);
  });

  it('upserts a scope atomically and reports whether it created the development', async () => {
    const development = {
      _id: developmentId,
      monitorId,
      mergeScopeKey: 'cluster-1',
      occurredAt: new Date('2026-07-21T20:05:00.000Z'),
      timelineAt: new Date('2026-07-21T20:05:00.000Z'),
      evidenceItemIds: [],
      clusterIds: [],
      alertIds: [],
    };
    const findOneAndUpdate = jest.fn().mockReturnValue({
      exec: async () => ({
        value: development,
        lastErrorObject: { updatedExisting: false },
      }),
    });
    const developmentModel = { findOneAndUpdate };
    const svc = new DevelopmentsService(
      developmentModel as never,
      {} as never,
      { t: (k: string) => k } as never,
    );
    jest.spyOn(svc, 'serialize').mockReturnValue({ id: developmentId } as never);

    const result = await svc.upsertByScope({
      monitorId,
      userId: '507f1f77bcf86cd799439013',
      title: 'first',
      summary: 'summary',
      evidenceItemIds: [earlyId],
      clusterIds: [developmentId],
      primaryEvidenceItemId: earlyId,
      mergeScopeKey: 'cluster-1',
      occurredAt: new Date('2026-07-21T20:05:00.000Z'),
    });

    expect(result.created).toBe(true);
    expect(result.development.id).toBe(developmentId);
    expect(findOneAndUpdate).toHaveBeenCalled();
  });
});
