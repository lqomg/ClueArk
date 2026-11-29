import { BadRequestException } from '@nestjs/common';
import { Types } from 'mongoose';
import { OfficialMonitorsAdminService } from './official-monitors-admin.service';

describe('OfficialMonitorsAdminService.reorder', () => {
  const idA = new Types.ObjectId();
  const idB = new Types.ObjectId();

  function buildService() {
    const rows = [{ _id: idA }, { _id: idB }];
    const monitorModel = {
      find: jest.fn().mockImplementation((filter: Record<string, unknown>) => {
        const chain = {
          sort: jest.fn().mockReturnThis(),
          select: jest.fn().mockReturnThis(),
          lean: jest.fn().mockReturnThis(),
          exec: jest.fn().mockResolvedValue(
            filter._id ? rows : rows.map((r) => ({ ...r, displayOrder: 0, sourceIds: [] })),
          ),
        };
        return chain;
      }),
      bulkWrite: jest.fn().mockResolvedValue({ modifiedCount: 2 }),
    };
    const subscriptions = {
      countByMonitorIds: jest.fn().mockResolvedValue(new Map()),
    };
    const service = Object.create(OfficialMonitorsAdminService.prototype) as OfficialMonitorsAdminService;
    Object.assign(service, {
      monitorModel,
      subscriptions,
      logger: { log: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn() },
    });
    return { service, monitorModel };
  }

  it('writes displayOrder by array index * 10', async () => {
    const { service, monitorModel } = buildService();
    await service.reorder([String(idB), String(idA)]);
    expect(monitorModel.bulkWrite).toHaveBeenCalledWith([
      {
        updateOne: {
          filter: { _id: idB, isOfficial: true, deletedAt: null },
          update: { $set: { displayOrder: 0 } },
        },
      },
      {
        updateOne: {
          filter: { _id: idA, isOfficial: true, deletedAt: null },
          update: { $set: { displayOrder: 10 } },
        },
      },
    ]);
  });

  it('rejects duplicate ids', async () => {
    const { service } = buildService();
    await expect(service.reorder([String(idA), String(idA)])).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it('rejects unknown official ids', async () => {
    const { service, monitorModel } = buildService();
    monitorModel.find.mockImplementation(() => ({
      sort: jest.fn().mockReturnThis(),
      select: jest.fn().mockReturnThis(),
      lean: jest.fn().mockReturnThis(),
      exec: jest.fn().mockResolvedValue([{ _id: idA }]),
    }));
    await expect(service.reorder([String(idA), String(idB)])).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });
});
