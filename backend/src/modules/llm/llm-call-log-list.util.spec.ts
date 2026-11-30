import { Types } from 'mongoose';
import { buildAdminLlmCallLogFilter, shouldEstimateLlmCallLogCount } from './llm-call-log-list.util';

describe('buildAdminLlmCallLogFilter', () => {
  it('returns empty filter for an unfiltered list', () => {
    expect(buildAdminLlmCallLogFilter({})).toEqual({});
    expect(shouldEstimateLlmCallLogCount({})).toBe(true);
  });

  it('maps equality filters and valid object ids', () => {
    const jobId = new Types.ObjectId().toString();
    const filter = buildAdminLlmCallLogFilter({
      task: 'authorDevelopment',
      status: 'failed',
      providerSlug: ' primary ',
      jobId,
    });
    expect(filter.task).toBe('authorDevelopment');
    expect(filter.status).toBe('failed');
    expect(filter.providerSlug).toBe('primary');
    expect(filter.jobId).toEqual(new Types.ObjectId(jobId));
    expect(shouldEstimateLlmCallLogCount(filter)).toBe(false);
  });

  it('ignores invalid object ids', () => {
    expect(buildAdminLlmCallLogFilter({ jobId: 'not-an-id' })).toEqual({});
  });
});
