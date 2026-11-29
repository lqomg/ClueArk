import { Types } from 'mongoose';
import { MonitoredSourcesService } from './monitored-sources.service';

describe('MonitoredSourcesService', () => {
  afterEach(() => {
    jest.useRealTimers();
  });

  it('wakes newly monitored sources so the worker can poll them promptly', async () => {
    const now = new Date('2026-07-07T12:00:00.000Z');
    jest.useFakeTimers().setSystemTime(now);

    const exec = jest.fn().mockResolvedValue({});
    const updateMany = jest.fn().mockReturnValue({ exec });
    const service = new MonitoredSourcesService({ updateMany } as never);
    const sourceId = '64b7f6c1f2a1b2c3d4e5f601';

    await service.applyMonitorSourceDiff([], [sourceId]);

    expect(updateMany).toHaveBeenNthCalledWith(
      1,
      { _id: { $in: [new Types.ObjectId(sourceId)] } },
      { $inc: { monitoredByCount: 1 }, $set: { nextPollAt: now } },
    );
  });
});
