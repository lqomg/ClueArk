import { normalizeMonitorBaselineStatus } from './monitor-baseline-status.util';

describe('normalizeMonitorBaselineStatus', () => {
  it('passes through known values', () => {
    expect(normalizeMonitorBaselineStatus('pending')).toBe('pending');
    expect(normalizeMonitorBaselineStatus('catching_up')).toBe('catching_up');
    expect(normalizeMonitorBaselineStatus('ready')).toBe('ready');
    expect(normalizeMonitorBaselineStatus('empty')).toBe('empty');
    expect(normalizeMonitorBaselineStatus('limited')).toBe('limited');
  });

  it('defaults historical missing field to ready', () => {
    expect(normalizeMonitorBaselineStatus(undefined, 'ready')).toBe('ready');
    expect(normalizeMonitorBaselineStatus('', 'failed')).toBe('ready');
  });

  it('defaults processing without field to pending', () => {
    expect(normalizeMonitorBaselineStatus(undefined, 'processing')).toBe('pending');
  });
});
