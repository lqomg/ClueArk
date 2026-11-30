import { Types } from 'mongoose';
import { AlertDerivedMetricsService } from './alert-derived-metrics.service';
import { rewriteAlertDedupeKey } from './alerts.service';

describe('official monitor lastActivity fallbacks', () => {
  it('rewriteAlertDedupeKey replaces owner segment', () => {
    const monitorId = new Types.ObjectId().toString();
    const from = new Types.ObjectId().toString();
    const to = new Types.ObjectId().toString();
    const cluster = new Types.ObjectId().toString();
    expect(rewriteAlertDedupeKey(`${monitorId}:${from}:${cluster}`, monitorId, from, to)).toBe(
      `${monitorId}:${to}:${cluster}`,
    );
  });

  it('computeMetricsFromAlerts uses development activity fallback when no alerts', () => {
    const svc = new AlertDerivedMetricsService(
      { find: jest.fn() } as never,
      { find: jest.fn() } as never,
      { countDocuments: jest.fn(), findOne: jest.fn() } as never,
    );
    const fallback = Date.parse('2026-08-04T12:00:00.000Z');
    const metrics = svc.computeMetricsFromAlerts([], 'Asia/Shanghai', 3, fallback + 3600_000, 2, fallback);
    expect(metrics.lastActivityAt).toBe(new Date(fallback).toISOString());
    expect(metrics.totalInWindow).toBe(0);
    expect(metrics.heatIndex).toBeGreaterThan(0);
  });

  it('computeMetricsFromAlerts does not award heat from bound source count alone', () => {
    const svc = new AlertDerivedMetricsService(
      { find: jest.fn() } as never,
      { find: jest.fn() } as never,
      { countDocuments: jest.fn(), findOne: jest.fn() } as never,
    );
    const now = Date.parse('2026-08-05T10:00:00.000Z');
    const metrics = svc.computeMetricsFromAlerts([], 'Asia/Shanghai', 28, now, 0, 0);
    expect(metrics.heatIndex).toBe(0);
  });

  it('computeMetricsFromAlerts prefers newer alert over older fallback', () => {
    const svc = new AlertDerivedMetricsService(
      { find: jest.fn() } as never,
      { find: jest.fn() } as never,
      { countDocuments: jest.fn(), findOne: jest.fn() } as never,
    );
    const alertAt = Date.parse('2026-08-05T10:00:00.000Z');
    const fallback = Date.parse('2026-08-04T12:00:00.000Z');
    const metrics = svc.computeMetricsFromAlerts(
      [{ publishedAt: new Date(alertAt) }],
      'Asia/Shanghai',
      1,
      alertAt + 1000,
      0,
      fallback,
    );
    expect(metrics.lastActivityAt).toBe(new Date(alertAt).toISOString());
  });
});
