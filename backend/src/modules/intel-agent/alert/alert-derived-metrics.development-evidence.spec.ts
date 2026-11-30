import { AlertDerivedMetricsService } from './alert-derived-metrics.service';

describe('AlertDerivedMetricsService.collectEvidenceScored', () => {
  it('falls back to development primary evidence when no alerts', async () => {
    const feedId = '507f1f77bcf86cd799439011';
    const monitorId = '507f1f77bcf86cd799439012';
    const alertModel = {
      find: jest.fn().mockReturnValue({
        sort: () => ({
          lean: () => ({
            exec: async () => [],
          }),
        }),
      }),
    };
    const feedItemModel = {
      find: jest.fn().mockReturnValue({
        lean: () => ({
          exec: async () => [
            {
              _id: feedId,
              title: 'Model X',
              summary: 'shipped',
              publishedAt: new Date('2026-07-21T00:00:00.000Z'),
            },
          ],
        }),
      }),
    };
    const developmentModel = {
      find: jest.fn().mockReturnValue({
        sort: () => ({
          limit: () => ({
            select: () => ({
              lean: () => ({
                exec: async () => [
                  {
                    primaryEvidenceItemId: feedId,
                    evidenceItemIds: [feedId],
                    timelineAt: new Date('2026-07-21T00:00:00.000Z'),
                  },
                ],
              }),
            }),
          }),
        }),
      }),
    };
    const svc = new AlertDerivedMetricsService(
      alertModel as never,
      feedItemModel as never,
      developmentModel as never,
    );
    const { scored } = await svc.collectEvidenceScored(
      monitorId,
      Date.parse('2026-07-15T00:00:00.000Z'),
      Date.parse('2026-07-22T00:00:00.000Z'),
      0.46,
    );
    expect(scored).toHaveLength(1);
    expect(String(scored[0]!.doc._id)).toBe(feedId);
    expect(scored[0]!.alertId).toBe('');
  });

  it('counts all developments in window', async () => {
    const countDocuments = jest.fn().mockReturnValue({ exec: async () => 2 });
    const svc = new AlertDerivedMetricsService(
      {} as never,
      {} as never,
      { countDocuments } as never,
    );

    await svc.countDevelopmentsBetween(
      '507f1f77bcf86cd799439012',
      Date.parse('2026-07-15T00:00:00.000Z'),
      Date.parse('2026-07-22T00:00:00.000Z'),
    );

    expect(countDocuments).toHaveBeenCalledWith(
      expect.not.objectContaining({
        relation: expect.anything(),
      }),
    );
  });
});
