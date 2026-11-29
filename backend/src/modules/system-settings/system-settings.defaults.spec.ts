import {
  DEFAULT_PLATFORM_SETTINGS,
  normalizePlatformSettings,
} from './system-settings.defaults';

describe('normalizePlatformSettings', () => {
  it('fills defaults when stored settings omit worker / cluster fields', () => {
    const normalized = normalizePlatformSettings({
      cluster: { lookbackDays: 3 },
    } as Partial<typeof DEFAULT_PLATFORM_SETTINGS>);
    expect(normalized.cluster.lookbackDays).toBe(3);
    expect(normalized.cluster.simTitle).toBe(DEFAULT_PLATFORM_SETTINGS.cluster.simTitle);
    expect(normalized.worker.queues.ingest).toBe(DEFAULT_PLATFORM_SETTINGS.worker.queues.ingest);
    expect(normalized.app.defaultTimezone).toBe('Asia/Shanghai');
  });

  it('only keeps known top-level keys', () => {
    const normalized = normalizePlatformSettings({
      cluster: DEFAULT_PLATFORM_SETTINGS.cluster,
      unknownBlob: { x: 1 },
    } as Partial<typeof DEFAULT_PLATFORM_SETTINGS>);
    expect(normalized).not.toHaveProperty('unknownBlob');
    expect(normalized.cluster.lookbackDays).toBe(
      DEFAULT_PLATFORM_SETTINGS.cluster.lookbackDays,
    );
    expect(normalized.monitor.defaultMinCosine).toBe(
      DEFAULT_PLATFORM_SETTINGS.monitor.defaultMinCosine,
    );
  });

  it('clamps worker queue concurrency', () => {
    const normalized = normalizePlatformSettings({
      worker: {
        ...DEFAULT_PLATFORM_SETTINGS.worker,
        queues: { ...DEFAULT_PLATFORM_SETTINGS.worker.queues, ingest: 999 },
      },
    });
    expect(normalized.worker.queues.ingest).toBe(20);
  });
});
