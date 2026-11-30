import { isExternalHttpUrl, pickNotificationSourceLink } from './notification-link.util';

describe('notification-link.util', () => {
  it('detects external http(s) urls', () => {
    expect(isExternalHttpUrl('https://example.com/a')).toBe(true);
    expect(isExternalHttpUrl('http://example.com/a')).toBe(true);
    expect(isExternalHttpUrl('/app/topics/x')).toBe(false);
    expect(isExternalHttpUrl('')).toBe(false);
    expect(isExternalHttpUrl(null)).toBe(false);
  });

  it('prefers feed item link when external', () => {
    expect(
      pickNotificationSourceLink({
        feedItemLink: 'https://truthsocial.com/@x/1',
        fallbackLink: '/app/topics/m?alertId=a',
      }),
    ).toBe('https://truthsocial.com/@x/1');
  });

  it('falls back when feed link missing or internal', () => {
    const fallback = '/app/topics/m?alertId=a';
    expect(pickNotificationSourceLink({ feedItemLink: '', fallbackLink: fallback })).toBe(
      fallback,
    );
    expect(
      pickNotificationSourceLink({
        feedItemLink: '/app/topics/m',
        fallbackLink: fallback,
      }),
    ).toBe(fallback);
  });
});
