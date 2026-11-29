import {
  isPushOnDevelopmentUpdateEnabled,
  resolveWakeNotifyPlan,
} from './wake-notify-plan.util';

describe('resolveWakeNotifyPlan', () => {
  it('pushes and creates inbox for a new card', () => {
    expect(
      resolveWakeNotifyPlan({
        created: true,
        textChanged: false,
      }),
    ).toEqual({ createInbox: true, enqueuePush: true, developmentEvent: 'created' });
  });

  it('skips medium upsert under important policy', () => {
    expect(
      resolveWakeNotifyPlan({
        created: false,
        textChanged: true,
        severity: 'medium',
      }),
    ).toEqual({ createInbox: false, enqueuePush: false, developmentEvent: null });
  });

  it('notifies and pushes high-severity upsert under important policy', () => {
    expect(
      resolveWakeNotifyPlan({
        created: false,
        textChanged: true,
        severity: 'high',
      }),
    ).toEqual({ createInbox: true, enqueuePush: true, developmentEvent: 'updated' });
  });

  it('notifies and pushes every material change under all policy', () => {
    expect(
      resolveWakeNotifyPlan({
        created: false,
        textChanged: true,
        notifyPolicy: 'all',
        severity: 'low',
      }),
    ).toEqual({ createInbox: true, enqueuePush: true, developmentEvent: 'updated' });
  });

  it('lets an official subscriber opt into routine updates', () => {
    expect(
      resolveWakeNotifyPlan({
        created: false,
        textChanged: true,
        notifyPolicy: 'important',
        includeRoutineUpdates: true,
        severity: 'low',
      }),
    ).toEqual({ createInbox: true, enqueuePush: true, developmentEvent: 'updated' });
  });

  it('skips inbox and push when off', () => {
    expect(
      resolveWakeNotifyPlan({
        created: true,
        textChanged: false,
        notifyPolicy: 'off',
      }),
    ).toEqual({ createInbox: false, enqueuePush: false, developmentEvent: null });
  });

  it('skips inbox and push when nothing changed', () => {
    expect(
      resolveWakeNotifyPlan({
        created: false,
        textChanged: false,
      }),
    ).toEqual({ createInbox: false, enqueuePush: false, developmentEvent: null });
  });

  it('treats missing flag as off', () => {
    expect(isPushOnDevelopmentUpdateEnabled(undefined)).toBe(false);
    expect(isPushOnDevelopmentUpdateEnabled(null)).toBe(false);
    expect(isPushOnDevelopmentUpdateEnabled(false)).toBe(false);
    expect(isPushOnDevelopmentUpdateEnabled(true)).toBe(true);
  });
});
