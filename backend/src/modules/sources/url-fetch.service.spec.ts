import { suggestUnreachableError, UrlFetchService } from './url-fetch.service';

describe('UrlFetchService', () => {
  const originalFetch = global.fetch;

  afterEach(() => {
    global.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  it('checkReachable uses direct fetch', async () => {
    const svc = new UrlFetchService();
    global.fetch = jest.fn(async () => {
      return new Response('ok', {
        status: 200,
        headers: { 'content-type': 'text/html' },
      });
    }) as typeof fetch;

    const reach = await svc.checkReachable('https://example.com/');
    expect(reach.ok).toBe(true);
    expect(reach.egress).toBe('direct');
  });

  it('fetchText returns body on success', async () => {
    const svc = new UrlFetchService();
    global.fetch = jest.fn(async () => {
      return new Response('<html>hi</html>', {
        status: 200,
        headers: { 'content-type': 'text/html' },
      });
    }) as typeof fetch;

    const page = await svc.fetchText('https://example.com/page');
    expect(page.ok).toBe(true);
    expect(page.egress).toBe('direct');
    expect(page.body).toContain('hi');
  });
});

describe('suggestUnreachableError', () => {
  it('keeps unreachable_url for invalid/missing reason', () => {
    expect(suggestUnreachableError({})).toBe('unreachable_url');
    expect(suggestUnreachableError({ reason: 'invalid_url' })).toBe('unreachable_url');
  });

  it('exposes detailed reasons', () => {
    expect(suggestUnreachableError({ reason: 'timeout' })).toBe('unreachable_timeout');
    expect(suggestUnreachableError({ reason: 'network_error' })).toBe('unreachable_network_error');
    expect(suggestUnreachableError({ reason: 'http_status' })).toBe('unreachable_http_status');
  });
});
