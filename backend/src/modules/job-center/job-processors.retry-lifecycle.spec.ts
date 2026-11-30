jest.mock('./job-handler.service', () => ({
  JobHandlerService: class JobHandlerService {},
}));

import { JobProcessorsService } from './job-processors.service';

describe('JobProcessorsService retry lifecycle', () => {
  it('keeps the Mongo job active for dedupe while BullMQ still has retries', async () => {
    const lifecycle = {
      findById: jest.fn().mockResolvedValue({ status: 'queued' }),
      markActive: jest.fn().mockResolvedValue(undefined),
      markRetrying: jest.fn().mockResolvedValue(undefined),
      markFailed: jest.fn().mockResolvedValue(undefined),
      markCompleted: jest.fn().mockResolvedValue(undefined),
    };
    const loggerService = {
      createLogger: jest.fn().mockReturnValue({
        debug: jest.fn(),
        error: jest.fn(),
      }),
    };
    const service = new JobProcessorsService(
      {} as never,
      lifecycle as never,
      {} as never,
      {} as never,
      loggerService as never,
    );
    const runWithLifecycle = (
      service as unknown as {
        runWithLifecycle: (
          job: {
            id: string;
            name: string;
            data: { mongoJobId: string };
            attemptsMade: number;
            opts: { attempts: number };
          },
          fn: () => Promise<Record<string, unknown>>,
        ) => Promise<void>;
      }
    ).runWithLifecycle.bind(service);
    const job = {
      id: 'bull-job',
      name: 'send_push',
      data: { mongoJobId: 'mongo-job' },
      attemptsMade: 0,
      opts: { attempts: 3 },
    };

    await expect(
      runWithLifecycle(job, async () => {
        throw new Error('push_delivery_busy');
      }),
    ).rejects.toThrow('push_delivery_busy');

    expect(lifecycle.markRetrying).toHaveBeenCalledWith(
      'mongo-job',
      'push_delivery_busy',
      expect.objectContaining({ attempts: 1 }),
    );
    expect(lifecycle.markFailed).not.toHaveBeenCalled();
  });
});
