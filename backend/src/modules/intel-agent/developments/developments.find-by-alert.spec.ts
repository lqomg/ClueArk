import { DevelopmentsService } from './developments.service';
import { Types } from 'mongoose';

describe('DevelopmentsService.findByAlertId', () => {
  const i18n = { t: (k: string) => k };

  it('returns null for invalid ids', async () => {
    const svc = new DevelopmentsService({} as never, {} as never, i18n as never);
    expect(await svc.findByAlertId('bad', 'bad')).toBeNull();
  });

  it('resolves via Alert.developmentId even when developments.alertIds is empty', async () => {
    const monitorId = new Types.ObjectId();
    const alertId = new Types.ObjectId();
    const developmentId = new Types.ObjectId();
    const alertExec = jest.fn().mockResolvedValue({ developmentId });
    const alertLean = jest.fn().mockReturnValue({ exec: alertExec });
    const alertSelect = jest.fn().mockReturnValue({ lean: alertLean });
    const alertFindOne = jest.fn().mockReturnValue({ select: alertSelect });
    const alertAggregate = jest.fn().mockReturnValue({ exec: jest.fn().mockResolvedValue([]) });

    const devExec = jest.fn().mockResolvedValue({
      _id: developmentId,
      monitorId,
      title: 'merged development',
      summary: 'kept after soft merge',
      alertIds: [],
    });
    const developmentModel = {
      findOne: jest.fn().mockReturnValue({ lean: () => ({ exec: devExec }) }),
    };

    const svc = new DevelopmentsService(
      developmentModel as never,
      { findOne: alertFindOne, aggregate: alertAggregate } as never,
      i18n as never,
    );

    const row = await svc.findByAlertId(String(monitorId), String(alertId));

    expect(String(alertFindOne.mock.calls[0]?.[0]._id)).toBe(String(alertId));
    expect(row?.id).toBe(String(developmentId));
    expect(row?.title).toBe('merged development');
  });

  it('fills lastMeaningfulAt from this alert when the card has none', async () => {
    const monitorId = new Types.ObjectId();
    const alertId = new Types.ObjectId();
    const developmentId = new Types.ObjectId();
    const publishedAt = new Date('2026-08-20T21:17:10Z');
    const alertExec = jest.fn().mockResolvedValue({ developmentId, publishedAt });
    const alertFindOne = jest.fn().mockReturnValue({
      select: () => ({ lean: () => ({ exec: alertExec }) }),
    });
    const developmentModel = {
      findOne: jest.fn().mockReturnValue({
        lean: () => ({
          exec: jest.fn().mockResolvedValue({
            _id: developmentId,
            monitorId,
            title: 'old card',
            summary: 'no stored lastMeaningfulAt',
            occurredAt: new Date('2026-08-14T07:35:13Z'),
            timelineAt: new Date('2026-08-14T07:35:13Z'),
            alertIds: [],
          }),
        }),
      }),
    };
    const svc = new DevelopmentsService(
      developmentModel as never,
      { findOne: alertFindOne, aggregate: jest.fn() } as never,
      i18n as never,
    );

    const row = await svc.findByAlertId(String(monitorId), String(alertId));

    expect(row?.lastMeaningfulAt).toBe('2026-08-20T21:17:10.000Z');
    expect(row?.timelineAt).toBe('2026-08-14T07:35:13.000Z');
  });

  it('does not overwrite a stored lastMeaningfulAt with this alert', async () => {
    const monitorId = new Types.ObjectId();
    const alertId = new Types.ObjectId();
    const developmentId = new Types.ObjectId();
    const alertFindOne = jest.fn().mockReturnValue({
      select: () => ({
        lean: () => ({
          exec: jest.fn().mockResolvedValue({
            developmentId,
            publishedAt: new Date('2026-08-20T21:17:10Z'),
          }),
        }),
      }),
    });
    const developmentModel = {
      findOne: jest.fn().mockReturnValue({
        lean: () => ({
          exec: jest.fn().mockResolvedValue({
            _id: developmentId,
            monitorId,
            title: 'new card',
            summary: 'already has lastMeaningfulAt',
            occurredAt: new Date('2026-08-14T07:35:13Z'),
            timelineAt: new Date('2026-08-14T07:35:13Z'),
            lastMeaningfulAt: new Date('2026-08-18T10:00:00Z'),
            alertIds: [],
          }),
        }),
      }),
    };
    const svc = new DevelopmentsService(
      developmentModel as never,
      { findOne: alertFindOne, aggregate: jest.fn() } as never,
      i18n as never,
    );

    const row = await svc.findByAlertId(String(monitorId), String(alertId));
    expect(row?.lastMeaningfulAt).toBe('2026-08-18T10:00:00.000Z');
  });
});
