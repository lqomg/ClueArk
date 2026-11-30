import { Types } from 'mongoose';
import { MonitorTuningService } from './monitor-tuning.service';

function execResult<T>(result: T) {
  return { exec: jest.fn().mockResolvedValue(result) };
}

function findOneLeanChain<T>(result: T) {
  return {
    lean: jest.fn().mockReturnValue(execResult(result)),
  };
}

describe('MonitorTuningService', () => {
  it('creates a versioned tuning profile for vector recall fields', async () => {
    const monitorId = new Types.ObjectId();
    const adminUserId = new Types.ObjectId();
    const existing = {
      _id: new Types.ObjectId(),
      monitorId,
      version: 2,
      extraEntities: ['xAI'],
      extraKeywords: ['Grok release'],
      vectorAddendum: '',
      updatedAt: new Date('2026-07-09T00:00:00.000Z'),
    };
    const updated = {
      ...existing,
      version: 3,
      extraEntities: ['xAI', 'Grok'],
      extraKeywords: ['Grok 4.5', 'model release'],
      vectorAddendum: 'Treat Grok launches as model launch milestones.',
      updatedBy: adminUserId,
      updatedAt: new Date('2026-07-09T01:00:00.000Z'),
    };
    const model = {
      findOne: jest
        .fn()
        .mockReturnValueOnce(findOneLeanChain(existing))
        .mockReturnValueOnce(findOneLeanChain(updated)),
      findOneAndUpdate: jest.fn().mockReturnValue({ lean: jest.fn().mockReturnValue(execResult(updated)) }),
    };
    const service = new MonitorTuningService(model as never);

    const result = await service.updateForAdmin(String(monitorId), String(adminUserId), {
      extraEntities: [' xAI ', 'Grok', 'xAI'],
      extraKeywords: ['Grok 4.5', 'model release'],
      vectorAddendum: 'Treat Grok launches as model launch milestones.',
    });

    expect(model.findOneAndUpdate).toHaveBeenCalledWith(
      { monitorId },
      expect.objectContaining({
        $set: expect.objectContaining({
          extraEntities: ['xAI', 'Grok'],
          extraKeywords: ['Grok 4.5', 'model release'],
          vectorAddendum: 'Treat Grok launches as model launch milestones.',
          updatedBy: adminUserId,
          version: 3,
        }),
        $unset: {
          bootstrapPromptAddendum: '',
          extractPromptAddendum: '',
          notificationPolicyNote: '',
        },
      }),
      expect.objectContaining({ upsert: true, new: true }),
    );
    expect(result).toEqual(
      expect.objectContaining({
        monitorId: String(monitorId),
        version: 3,
        extraEntities: ['xAI', 'Grok'],
        extraKeywords: ['Grok 4.5', 'model release'],
      }),
    );

    const effective = await service.getEffectiveForMonitor(String(monitorId));
    expect(effective).toEqual({
      version: 3,
      vectorTuning: {
        extraEntities: ['xAI', 'Grok'],
        extraKeywords: ['Grok 4.5', 'model release'],
        vectorAddendum: 'Treat Grok launches as model launch milestones.',
      },
    });
  });

  it('keeps existing fields when a patch only changes one tuning field', async () => {
    const monitorId = new Types.ObjectId();
    const adminUserId = new Types.ObjectId();
    const existing = {
      _id: new Types.ObjectId(),
      monitorId,
      version: 4,
      extraEntities: ['xAI'],
      extraKeywords: ['Grok release'],
      vectorAddendum: 'Existing vector guidance.',
      updatedBy: new Types.ObjectId(),
      createdAt: new Date('2026-07-09T00:00:00.000Z'),
      updatedAt: new Date('2026-07-09T00:00:00.000Z'),
    };
    const updated = {
      ...existing,
      version: 5,
      vectorAddendum: 'Updated vector guidance.',
      updatedBy: adminUserId,
      updatedAt: new Date('2026-07-09T01:00:00.000Z'),
    };
    const model = {
      findOne: jest.fn().mockReturnValue(findOneLeanChain(existing)),
      findOneAndUpdate: jest.fn().mockReturnValue({ lean: jest.fn().mockReturnValue(execResult(updated)) }),
    };
    const service = new MonitorTuningService(model as never);

    await service.updateForAdmin(String(monitorId), String(adminUserId), {
      vectorAddendum: 'Updated vector guidance.',
    });

    expect(model.findOneAndUpdate).toHaveBeenCalledWith(
      { monitorId },
      expect.objectContaining({
        $set: expect.objectContaining({
          version: 5,
          extraEntities: ['xAI'],
          extraKeywords: ['Grok release'],
          vectorAddendum: 'Updated vector guidance.',
        }),
        $unset: {
          bootstrapPromptAddendum: '',
          extractPromptAddendum: '',
          notificationPolicyNote: '',
        },
      }),
      expect.objectContaining({ upsert: true, new: true }),
    );
  });
});
