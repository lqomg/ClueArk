import { JobTickScheduler } from './job-tick.scheduler';

describe('JobTickScheduler push delivery requeue tick', () => {
  it('requeues recoverable notification deliveries', async () => {
    const notifications = {
      requeueRecoverablePushDeliveries: jest.fn().mockResolvedValue(2),
    };
    const loggerService = {
      createLogger: jest.fn().mockReturnValue({
        debug: jest.fn(),
        warn: jest.fn(),
        error: jest.fn(),
        log: jest.fn(),
      }),
    };
    const Scheduler = JobTickScheduler as unknown as new (
      ...args: unknown[]
    ) => JobTickScheduler;
    const service = new Scheduler(
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      loggerService,
      notifications,
      {} as never,
    );

    await service.runPushDeliveryRequeueCron();

    expect(notifications.requeueRecoverablePushDeliveries).toHaveBeenCalledWith(100);
  });
});
