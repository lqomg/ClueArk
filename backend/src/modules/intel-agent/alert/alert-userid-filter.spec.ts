/**
 * Regression: official monitor metrics / list must filter by userId to avoid cross-subscriber leakage and N× amplification.
 */
import { Types } from 'mongoose';
import { AlertsService } from './alerts.service';
import { AlertDerivedMetricsService } from './alert-derived-metrics.service';

describe('Alert userId filter contract', () => {
  it('listForMonitor filter includes optional userId', async () => {
    const find = jest.fn().mockReturnValue({
      sort: jest.fn().mockReturnThis(),
      skip: jest.fn().mockReturnThis(),
      limit: jest.fn().mockReturnThis(),
      lean: jest.fn().mockReturnThis(),
      exec: jest.fn().mockResolvedValue([]),
    });
    const countDocuments = jest.fn().mockReturnValue({
      exec: jest.fn().mockResolvedValue(0),
    });
    const svc = new AlertsService(
      { find, countDocuments, findOne: jest.fn() } as never,
      { find: jest.fn() } as never,
      { isEnabled: () => false, publicUrl: () => null } as never,
      { t: jest.fn((k: string) => k) } as never,
      {
        createLogger: () => ({
          debug: jest.fn(),
          warn: jest.fn(),
          log: jest.fn(),
          error: jest.fn(),
        }),
      } as never,
    );
    const monitorId = new Types.ObjectId().toString();
    const userId = new Types.ObjectId().toString();
    await svc.listForMonitor(monitorId, { page: 1, pageSize: 20, userId });
    expect(find).toHaveBeenCalledWith(
      expect.objectContaining({
        monitorId: expect.any(Types.ObjectId),
        userId: expect.any(Types.ObjectId),
      }),
    );
  });

  it('listAlertsInWindow filter includes optional owner userId', async () => {
    const find = jest.fn().mockReturnValue({
      sort: jest.fn().mockReturnThis(),
      lean: jest.fn().mockReturnThis(),
      exec: jest.fn().mockResolvedValue([]),
    });
    const svc = new AlertDerivedMetricsService(
      { find } as never,
      { find: jest.fn() } as never,
      { countDocuments: jest.fn() } as never,
    );
    const monitorId = new Types.ObjectId().toString();
    const ownerUserId = new Types.ObjectId().toString();
    const start = Date.parse('2026-08-01T00:00:00.000Z');
    const end = Date.parse('2026-08-02T00:00:00.000Z');
    await svc.listAlertsInWindow(monitorId, start, end, ownerUserId);
    expect(find).toHaveBeenCalledWith(
      expect.objectContaining({
        monitorId: expect.any(Types.ObjectId),
        userId: expect.any(Types.ObjectId),
        publishedAt: expect.any(Object),
      }),
    );
  });
});
