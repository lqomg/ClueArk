import { redactMonitorForNonOwner, serializeMonitorPublic, type MonitorPublic } from './monitor.serialize';

describe('monitor.serialize', () => {
  it('defaults isOwner to false', () => {
    const pub = serializeMonitorPublic(
      {
        _id: '507f1f77bcf86cd799439011',
        title: 't',
        description: '',
        topicPrompt: '',
        sourceIds: [],
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      0.45,
    );
    expect(pub.isOwner).toBe(false);
  });

  it('redactMonitorForNonOwner clears private judge fields and alert toggles', () => {
    const pub = {
      id: 'm1',
      judge: { quoteMaxLength: 4000, criteriaPrompt: 'secret criteria' },
      criteriaPromptDefault: 'default secret',
      semanticFacets: [{ key: 'a', label: 'A', queryText: 'q' }],
      emailOnDevelopmentUpdate: true,
      title: 'keep',
    } as unknown as MonitorPublic;
    const redacted = redactMonitorForNonOwner(pub);
    expect(redacted.judge.criteriaPrompt).toBe('');
    expect(redacted.criteriaPromptDefault).toBe('');
    expect(redacted.semanticFacets).toEqual([]);
    expect(redacted.emailOnDevelopmentUpdate).toBe(false);
    expect(redacted.title).toBe('keep');
  });
});
