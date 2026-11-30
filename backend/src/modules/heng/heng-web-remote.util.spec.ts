import {
  isDeepSeekFetchEndpoint,
  isDeepSeekSearchEndpoint,
} from './heng-web-remote.util';

describe('heng-web-remote.util', () => {
  it('detects DeepSeek Search / Fetch endpoints', () => {
    expect(isDeepSeekSearchEndpoint('https://api.deepseek.com/v1/tools/search')).toBe(true);
    expect(isDeepSeekFetchEndpoint('https://api.deepseek.com/v1/tools/fetch')).toBe(true);
  });

  it('treats KeeEnable-style search as generic', () => {
    expect(isDeepSeekSearchEndpoint('https://api.keenable.ai/v1/search')).toBe(false);
    expect(isDeepSeekFetchEndpoint('https://api.keenable.ai/v1/search')).toBe(false);
  });
});
