import { SOCIAL_PLATFORM } from '../../social-platform';
import { ExamplePlatformHandler } from './example.platform-handler';
import { SocialPlatformRegistry } from './social-platform.registry';
import { TruthSocialPlatformHandler } from './truthsocial.platform-handler';
import { XPlatformHandler } from './x.platform-handler';
import { StubSocialUpstream } from './stub.social-upstream';

describe('SocialPlatformRegistry', () => {
  it('registers x and truthsocial handlers', () => {
    const registry = new SocialPlatformRegistry([
      new XPlatformHandler(),
      new TruthSocialPlatformHandler(),
    ]);
    registry.onModuleInit();
    expect(registry.get(SOCIAL_PLATFORM.X).profileUrl('Ada')).toContain('x.com');
    expect(registry.get(SOCIAL_PLATFORM.TRUTHSOCIAL).profileUrl('realDonaldTrump')).toContain(
      'truthsocial.com',
    );
    expect(registry.platforms().sort()).toEqual(
      [SOCIAL_PLATFORM.X, SOCIAL_PLATFORM.TRUTHSOCIAL].sort(),
    );
  });

  it('accepts an extra example handler when registered manually (extension proof)', () => {
    const registry = new SocialPlatformRegistry([
      new XPlatformHandler(),
      new TruthSocialPlatformHandler(),
    ]);
    registry.onModuleInit();
    const example = new ExamplePlatformHandler();
    // Example uses a non-enum platform string; register still works for DIY extensions.
    registry.register(example);
    expect(registry.tryGet('example')?.profileUrl('bot')).toContain('example.invalid');
  });
});

describe('StubSocialUpstream', () => {
  it('is never configured and rejects fetch (DI swap target)', async () => {
    const stub = new StubSocialUpstream();
    expect(stub.id).toBe('stub');
    expect(stub.isConfigured()).toBe(false);
    await expect(
      stub.fetchPosts({
        platform: SOCIAL_PLATFORM.X,
        userId: '1',
        screenName: 'a',
        sinceId: null,
        maxItems: 1,
      }),
    ).rejects.toThrow(/stub_social_upstream/);
  });
});
