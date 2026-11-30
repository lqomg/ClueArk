import { Types } from 'mongoose';
import { DevelopmentsService } from './developments.service';

describe('DevelopmentsService.listLatestPerMonitor', () => {
  const i18n = { t: (k: string) => k };

  it('returns empty map when no valid monitor ids', async () => {
    const aggregate = jest.fn();
    const svc = new DevelopmentsService(
      { aggregate } as never,
      { aggregate: jest.fn() } as never,
      i18n as never,
    );
    await expect(svc.listLatestPerMonitor(['nope', ''], 2160)).resolves.toEqual(new Map());
    expect(aggregate).not.toHaveBeenCalled();
  });

  it('groups latest activity per monitor and skips lastMeaningful hydrate', async () => {
    const monitorA = new Types.ObjectId();
    const monitorB = new Types.ObjectId();
    const idA = new Types.ObjectId();
    const aggregate = jest.fn((_pipeline: Array<Record<string, unknown>>) => ({
      exec: jest.fn().mockResolvedValue([
        {
          _id: monitorA,
          doc: {
            _id: idA,
            monitorId: monitorA,
            title: 'latest-a',
            summary: 's',
            timelineAt: new Date('2026-08-20T00:00:00Z'),
            lastMeaningfulAt: new Date('2026-08-28T04:00:00Z'),
          },
        },
      ]),
    }));
    const svc = new DevelopmentsService(
      { aggregate } as never,
      { aggregate: jest.fn() } as never,
      i18n as never,
    );
    const out = await svc.listLatestPerMonitor(
      [String(monitorA), String(monitorB), String(monitorA)],
      2160,
    );
    expect(out.size).toBe(1);
    expect(out.get(String(monitorA))?.title).toBe('latest-a');
    expect(aggregate).toHaveBeenCalledTimes(1);
    const pipeline = aggregate.mock.calls[0][0] as Array<Record<string, unknown>>;
    expect(pipeline.some((s) => Boolean(s.$count))).toBe(false);
    expect(pipeline.some((s) => Boolean(s.$limit))).toBe(false);
    const add = pipeline.find((s) => Boolean(s.$addFields)) as { $addFields: { _activityAt: unknown } };
    expect(add.$addFields._activityAt).toEqual({ $ifNull: ['$lastMeaningfulAt', '$timelineAt'] });
    const sort = pipeline.find((s) => Boolean(s.$sort)) as { $sort: { _activityAt: number; _id: number } };
    expect(sort.$sort._activityAt).toBe(-1);
    const group = pipeline.find((s) => Boolean(s.$group)) as {
      $group: { _id: string; doc: { $first: string } };
    };
    expect(group.$group._id).toBe('$monitorId');
    expect(group.$group.doc).toEqual({ $first: '$$ROOT' });
  });
});
