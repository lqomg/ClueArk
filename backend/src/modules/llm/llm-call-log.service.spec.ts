import { LLM_CALL_LOG_LIST_EXCLUSION } from './llm-call-log.constants';
import { LlmCallLogService } from './llm-call-log.service';

describe('LlmCallLogService.list', () => {
  function mockQuery(items: unknown[]) {
    const query = {
      select: jest.fn().mockReturnThis(),
      sort: jest.fn().mockReturnThis(),
      skip: jest.fn().mockReturnThis(),
      limit: jest.fn().mockReturnThis(),
      lean: jest.fn().mockReturnThis(),
      exec: jest.fn().mockResolvedValue(items),
    };
    return query;
  }

  it('estimates total on an unfiltered page and omits preview fields', async () => {
    const query = mockQuery([{ providerSlug: 'primary' }]);
    const model = {
      find: jest.fn().mockReturnValue(query),
      estimatedDocumentCount: jest.fn().mockReturnValue({ exec: jest.fn().mockResolvedValue(143282) }),
      countDocuments: jest.fn(),
    };
    const service = new LlmCallLogService(model as never);

    const result = await service.list({}, 1, 30);

    expect(model.find).toHaveBeenCalledWith({});
    expect(query.select).toHaveBeenCalledWith(LLM_CALL_LOG_LIST_EXCLUSION);
    expect(query.skip).toHaveBeenCalledWith(0);
    expect(query.limit).toHaveBeenCalledWith(30);
    expect(model.estimatedDocumentCount).toHaveBeenCalled();
    expect(model.countDocuments).not.toHaveBeenCalled();
    expect(result.total).toBe(143282);
    expect(result.items).toHaveLength(1);
  });

  it('uses exact count when filters are present', async () => {
    const query = mockQuery([]);
    const model = {
      find: jest.fn().mockReturnValue(query),
      estimatedDocumentCount: jest.fn(),
      countDocuments: jest.fn().mockReturnValue({ exec: jest.fn().mockResolvedValue(12) }),
    };
    const service = new LlmCallLogService(model as never);
    const filter = { task: 'authorDevelopment' };

    const result = await service.list(filter, 2, 30);

    expect(model.find).toHaveBeenCalledWith(filter);
    expect(query.skip).toHaveBeenCalledWith(30);
    expect(model.countDocuments).toHaveBeenCalledWith(filter);
    expect(model.estimatedDocumentCount).not.toHaveBeenCalled();
    expect(result.total).toBe(12);
  });
});
