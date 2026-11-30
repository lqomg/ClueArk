import { Inject, Injectable, OnModuleInit } from '@nestjs/common';
import { SOCIAL_PLATFORMS, type SocialPlatform } from '../../social-platform';
import {
  SOCIAL_PLATFORM_HANDLERS,
  type SocialPlatformHandler,
} from './social-platform.handler';

@Injectable()
export class SocialPlatformRegistry implements OnModuleInit {
  private readonly byPlatform = new Map<SocialPlatform, SocialPlatformHandler>();

  constructor(
    @Inject(SOCIAL_PLATFORM_HANDLERS)
    private readonly handlers: SocialPlatformHandler[],
  ) {}

  onModuleInit(): void {
    for (const handler of this.handlers ?? []) {
      this.register(handler);
    }
    for (const platform of SOCIAL_PLATFORMS) {
      if (!this.byPlatform.has(platform)) {
        throw new Error(`social_platform_handler_missing platform=${platform}`);
      }
    }
  }

  register(handler: SocialPlatformHandler): void {
    if (this.byPlatform.has(handler.platform)) {
      throw new Error(`social_platform_handler_duplicate platform=${handler.platform}`);
    }
    this.byPlatform.set(handler.platform, handler);
  }

  get(platform: string): SocialPlatformHandler {
    const key = platform.trim().toLowerCase() as SocialPlatform;
    const handler = this.byPlatform.get(key);
    if (!handler) {
      throw new Error(`social_platform_handler_unknown platform=${platform}`);
    }
    return handler;
  }

  tryGet(platform: string): SocialPlatformHandler | null {
    const key = platform.trim().toLowerCase() as SocialPlatform;
    return this.byPlatform.get(key) ?? null;
  }

  list(): SocialPlatformHandler[] {
    return [...this.byPlatform.values()];
  }

  platforms(): SocialPlatform[] {
    return [...this.byPlatform.keys()];
  }
}
