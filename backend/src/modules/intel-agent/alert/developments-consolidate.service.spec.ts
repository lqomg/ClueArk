import { DevelopmentsConsolidateService } from './developments-consolidate.service';
import { COLD_START } from './cold-start.defaults';

const MONITOR_ID = '507f1f77bcf86cd799439012';
const KEEPER_ID = '507f1f77bcf86cd799439021';
const LOSER_ID = '507f1f77bcf86cd799439022';
const GRAY_KEEPER_ID = '507f1f77bcf86cd799439023';
const GRAY_LOSER_ID = '507f1f77bcf86cd799439024';

function vec70(): [number[], number[]] {
  return [
    [1, 0, 0, 0],
    [0.7, Math.sqrt(1 - 0.49), 0, 0],
  ];
}

function listedRow(partial: {
  id: string;
  title: string;
  mergeScopeKey: string;
  clusterIds: string[];
  primaryEvidenceItemId: string;
  evidenceItemIds: string[];
}) {
  return {
    ...partial,
    summary: partial.title,
    timelineAt: '2026-08-16T00:00:00.000Z',
    occurredAt: '2026-08-16T00:00:00.000Z',
  };
}

describe('DevelopmentsConsolidateService', () => {
  function build(opts: {
    rows: ReturnType<typeof listedRow>[];
    vectors: Map<string, number[]>;
    attach?: jest.Mock;
  }) {
    const monitor = {
      _id: MONITOR_ID,
      userId: '507f1f77bcf86cd799439013',
      title: 'US-Iran War Developments',
      topicPrompt: 'war developments',
      topicScope: { focus: [], exclude: [], notes: '' },
      judge: { quoteMaxLength: 4000, criteriaPrompt: '' },
      criteriaPromptDefault: '',
      entities: ['Trump'],
      keywords: [],
    };
    const merge = jest.fn().mockImplementation(async (id: string) => ({ id }));
    const deleteById = jest.fn().mockResolvedValue(true);
    const getOne = jest.fn().mockImplementation(async (_monitorId: string, id: string) => {
      const row = opts.rows.find((r) => r.id === id);
      return row ?? null;
    });
    const developments = {
      listForConsolidate: jest.fn().mockResolvedValue(opts.rows),
      getOne,
      merge,
      deleteById,
    };
    const vectorStore = {
      getFeedItemVectors: jest.fn().mockResolvedValue(opts.vectors),
    };
    const chooseAttach =
      opts.attach ??
      jest.fn().mockResolvedValue({
        ok: true,
        attachDevelopmentId: null,
        reason: 'different_fact',
      });
    const svc = new DevelopmentsConsolidateService(
      { findById: () => ({ exec: async () => monitor }) } as never,
      developments as never,
      vectorStore as never,
      { chooseAttach } as never,
      {
        createLogger: () => ({
          log: jest.fn(),
          warn: jest.fn(),
          error: jest.fn(),
          debug: jest.fn(),
        }),
      } as never,
    );
    return { svc, merge, deleteById, chooseAttach, developments };
  }

  it('applies cluster identity merge without calling attach LLM or notifying', async () => {
    const [va, vb] = vec70();
    const { svc, merge, deleteById, chooseAttach } = build({
      rows: [
        listedRow({
          id: KEEPER_ID,
          title: 'Trump Instructs Hegseth to Reduce US-SK Military Drills',
          mergeScopeKey: 'aaaaaaaaaaaaaaaaaaaaaaaa',
          clusterIds: ['aaaaaaaaaaaaaaaaaaaaaaaa'],
          primaryEvidenceItemId: 'bbbbbbbbbbbbbbbbbbbbbbbb',
          evidenceItemIds: ['bbbbbbbbbbbbbbbbbbbbbbbb', 'cccccccccccccccccccccccc'],
        }),
        listedRow({
          id: LOSER_ID,
          title: 'Trump Orders Reduction of US-SK Joint Military Exercises',
          mergeScopeKey: 'dddddddddddddddddddddddd',
          clusterIds: ['aaaaaaaaaaaaaaaaaaaaaaaa', 'dddddddddddddddddddddddd'],
          primaryEvidenceItemId: 'eeeeeeeeeeeeeeeeeeeeeeee',
          evidenceItemIds: ['eeeeeeeeeeeeeeeeeeeeeeee'],
        }),
      ],
      vectors: new Map([
        ['bbbbbbbbbbbbbbbbbbbbbbbb', va],
        ['eeeeeeeeeeeeeeeeeeeeeeee', vb],
      ]),
    });

    const preview = await svc.preview(MONITOR_ID, { grayZone: false });
    expect(preview.edges).toEqual([
      expect.objectContaining({
        keeperId: KEEPER_ID,
        loserId: LOSER_ID,
        reason: 'cluster',
      }),
    ]);
    expect(chooseAttach).not.toHaveBeenCalled();

    const applied = await svc.apply(MONITOR_ID, { grayZone: false });
    expect(applied.notified).toBe(false);
    expect(applied.merged).toBe(1);
    expect(chooseAttach).not.toHaveBeenCalled();
    expect(merge).toHaveBeenCalledWith(
      KEEPER_ID,
      MONITOR_ID,
      expect.objectContaining({
        evidenceItemIds: ['eeeeeeeeeeeeeeeeeeeeeeee'],
        clusterIds: expect.arrayContaining([
          'aaaaaaaaaaaaaaaaaaaaaaaa',
          'dddddddddddddddddddddddd',
        ]),
      }),
    );
    expect(deleteById).toHaveBeenCalledWith(LOSER_ID, MONITOR_ID);
  });

  it('gray-zone apply merges only when attach LLM returns the keeper id', async () => {
    const [va, vb] = vec70();
    const attach = jest.fn().mockResolvedValue({
      ok: true,
      attachDevelopmentId: GRAY_KEEPER_ID,
      reason: 'same_fact',
    });
    const { svc, merge, deleteById } = build({
      rows: [
        listedRow({
          id: GRAY_KEEPER_ID,
          title: 'US and Iran discuss shipping lanes',
          mergeScopeKey: 'ffffffffffffffffffffffff',
          clusterIds: ['ffffffffffffffffffffffff'],
          primaryEvidenceItemId: '111111111111111111111111',
          evidenceItemIds: ['111111111111111111111111', '222222222222222222222222'],
        }),
        listedRow({
          id: GRAY_LOSER_ID,
          title: 'Trump threatens to bomb Oman',
          mergeScopeKey: '333333333333333333333333',
          clusterIds: ['333333333333333333333333'],
          primaryEvidenceItemId: '444444444444444444444444',
          evidenceItemIds: ['444444444444444444444444'],
        }),
      ],
      vectors: new Map([
        ['111111111111111111111111', va],
        ['444444444444444444444444', vb],
      ]),
      attach,
    });

    const skipped = await svc.preview(MONITOR_ID, { grayZone: false });
    expect(skipped.edges).toEqual([]);
    expect(skipped.grayZonePairs).toHaveLength(1);
    expect(attach).not.toHaveBeenCalled();

    const applied = await svc.apply(MONITOR_ID, { grayZone: true });
    expect(applied.notified).toBe(false);
    expect(applied.merged).toBe(1);
    expect(applied.edges[0]).toEqual(
      expect.objectContaining({
        keeperId: GRAY_KEEPER_ID,
        loserId: GRAY_LOSER_ID,
        reason: 'llm',
      }),
    );
    expect(merge).toHaveBeenCalledTimes(1);
    expect(deleteById).toHaveBeenCalledWith(GRAY_LOSER_ID, MONITOR_ID);
  });

  it('gray-zone apply does not merge when attach LLM refuses', async () => {
    const [va, vb] = vec70();
    const attach = jest.fn().mockResolvedValue({
      ok: true,
      attachDevelopmentId: null,
      reason: 'different_fact',
    });
    const { svc, merge, deleteById } = build({
      rows: [
        listedRow({
          id: GRAY_KEEPER_ID,
          title: 'US and Iran discuss shipping lanes',
          mergeScopeKey: 'ffffffffffffffffffffffff',
          clusterIds: ['ffffffffffffffffffffffff'],
          primaryEvidenceItemId: '111111111111111111111111',
          evidenceItemIds: ['111111111111111111111111'],
        }),
        listedRow({
          id: GRAY_LOSER_ID,
          title: 'Trump threatens to bomb Oman',
          mergeScopeKey: '333333333333333333333333',
          clusterIds: ['333333333333333333333333'],
          primaryEvidenceItemId: '444444444444444444444444',
          evidenceItemIds: ['444444444444444444444444'],
        }),
      ],
      vectors: new Map([
        ['111111111111111111111111', va],
        ['444444444444444444444444', vb],
      ]),
      attach,
    });

    const applied = await svc.apply(MONITOR_ID, { grayZone: true });
    expect(applied.merged).toBe(0);
    expect(applied.edges).toEqual([]);
    expect(applied.notified).toBe(false);
    expect(merge).not.toHaveBeenCalled();
    expect(deleteById).not.toHaveBeenCalled();
    expect(attach).toHaveBeenCalled();
  });

  it('admin preview uses consolidateAdminCap', async () => {
    const { svc, developments } = build({
      rows: [],
      vectors: new Map(),
    });
    await svc.preview(MONITOR_ID);
    expect(developments.listForConsolidate).toHaveBeenCalledWith(
      MONITOR_ID,
      COLD_START.consolidateAdminCap,
    );
  });
});
