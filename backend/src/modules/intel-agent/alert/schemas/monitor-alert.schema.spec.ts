import { MonitorAlertSchema } from './monitor-alert.schema';

describe('MonitorAlertSchema indexes', () => {
  it('keeps dedupeKey unique for concurrent alert creation', () => {
    const index = MonitorAlertSchema.indexes().find(
      ([fields]) => fields.dedupeKey === 1,
    );

    expect(index?.[1]).toMatchObject({ unique: true });
  });

  it('indexes pending thread recovery scans by status and age', () => {
    const index = MonitorAlertSchema.indexes().find(
      ([fields]) =>
        fields.suppressReason === 1 &&
        fields.notified === 1 &&
        fields.updatedAt === 1,
    );

    expect(index?.[1]).toMatchObject({ background: true });
  });
});
