import { Injectable } from '@nestjs/common';
import {
  checkUrlReachable,
  type UrlReachProbeMode,
  type UrlReachabilityResult,
} from './url-check.util';

export type UrlFetchEgress = 'direct';

export type RoutedReachabilityResult = UrlReachabilityResult & {
  egress: UrlFetchEgress;
};

export type RoutedTextFetchResult = {
  ok: boolean;
  status?: number;
  finalUrl?: string;
  contentType?: string;
  body?: string;
  bytes?: number;
  elapsedMs?: number;
  reason?: string;
  egress: UrlFetchEgress;
  error?: string;
};

@Injectable()
export class UrlFetchService {
  /** Default direct timeout for suggest / probe (overridable by caller). */
  static readonly SUGGEST_REACH_TIMEOUT_MS = 10_000;

  /** Reachability check for suggest / probe (direct from host). */
  async checkReachable(
    rawUrl: string,
    mode: UrlReachProbeMode = 'get_only',
    opts?: { timeoutMs?: number },
  ): Promise<RoutedReachabilityResult> {
    const timeoutMs = opts?.timeoutMs ?? UrlFetchService.SUGGEST_REACH_TIMEOUT_MS;
    const reach = await checkUrlReachable(rawUrl, mode, { timeoutMs });
    return { ...reach, egress: 'direct' };
  }

  /** Fetch HTML/text (direct from host). */
  async fetchText(
    rawUrl: string,
    opts?: { timeoutMs?: number; maxBytes?: number },
  ): Promise<RoutedTextFetchResult> {
    const timeoutMs = opts?.timeoutMs ?? 15_000;
    const maxBytes = opts?.maxBytes ?? 3_000_000;
    const start = Date.now();
    try {
      const res = await fetch(rawUrl, {
        redirect: 'follow',
        signal: AbortSignal.timeout(timeoutMs),
        headers: {
          'user-agent': 'ClueArk-HengSuggest/1.0',
          accept: 'text/html, application/xhtml+xml, application/xml;q=0.9, */*;q=0.8',
        },
      });
      const buf = Buffer.from(await res.arrayBuffer());
      const slice = buf.length > maxBytes ? buf.subarray(0, maxBytes) : buf;
      const body = slice.toString('utf8');
      const ok = res.ok;
      return {
        ok,
        status: res.status,
        finalUrl: res.url || rawUrl,
        contentType: res.headers.get('content-type') || undefined,
        body,
        bytes: buf.length,
        elapsedMs: Date.now() - start,
        reason: ok ? undefined : 'http_status',
        egress: 'direct',
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      const reason = /aborted|timeout/i.test(msg) ? 'timeout' : 'network_error';
      return {
        ok: false,
        elapsedMs: Date.now() - start,
        reason,
        egress: 'direct',
        error: msg.slice(0, 200),
      };
    }
  }
}

/** suggest failure codes: keep unreachable_ prefix with detailed reason. */
export function suggestUnreachableError(reach: Pick<UrlReachabilityResult, 'reason'>): string {
  if (!reach.reason || reach.reason === 'invalid_url') return 'unreachable_url';
  return `unreachable_${reach.reason}`;
}
