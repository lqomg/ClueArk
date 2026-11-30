jest.mock('bcrypt', () => ({
  hash: jest.fn(),
  compare: jest.fn(),
  genSalt: jest.fn(),
}));

import { DevelopmentsController } from './developments.controller';

describe('DevelopmentsController guest localize enqueue', () => {
  it('does not enqueue localize jobs for anonymous viewers', async () => {
    const enqueueMissingForViewer = jest.fn().mockResolvedValue(undefined);
    const localizeDevelopments = jest
      .fn()
      .mockImplementation(async (items: unknown[]) => items);
    const ctrl = new DevelopmentsController(
      {
        listForMonitor: jest.fn().mockResolvedValue({
          items: [
            {
              id: 'd1',
              monitorId: 'm1',
              title: 't',
              summary: 's',
              type: 'new_fact',
              severity: 'medium',
              evidenceItemIds: [],
              occurredAt: '2026-08-20T00:00:00.000Z',
              timelineAt: '2026-08-20T00:00:00.000Z',
              lastMeaningfulAt: null,
              sourcePreviews: [],
            },
          ],
          page: 1,
          pageSize: 20,
          total: 1,
        }),
      } as never,
      { localizeDevelopments } as never,
      { enqueueMissingForViewer } as never,
      { getLocaleOrDefault: jest.fn() } as never,
      { assertReadableIntelligenceReady: jest.fn().mockResolvedValue(undefined) } as never,
      { markTopicRead: jest.fn() } as never,
      { getCached: () => ({ app: { defaultLocale: 'en', defaultTimezone: 'Asia/Shanghai' } }) } as never,
    );

    await ctrl.list(null, 'm1', { page: 1, pageSize: 20 } as never, { 'x-lang': 'zh-CN' });
    expect(enqueueMissingForViewer).not.toHaveBeenCalled();
  });
});
