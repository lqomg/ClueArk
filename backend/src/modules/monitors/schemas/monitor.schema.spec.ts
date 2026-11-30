import { MonitorSchema } from './monitor.schema';

describe('MonitorSchema indexes', () => {
  it('indexes bound source monitor lookup for item.ready rule recall', () => {
    const hasIndex = MonitorSchema.indexes().some(([fields]) => {
      return (
        fields.sourceIds === 1 &&
        fields.createStatus === 1 &&
        fields.deletedAt === 1
      );
    });

    expect(hasIndex).toBe(true);
  });
});
