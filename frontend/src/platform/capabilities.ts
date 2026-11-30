import { isTauri } from '@/lib/platform';

/**
 * Runtime capability matrix: pages query here instead of calling isTauri() directly.
 * Extend with mobile_* when native mobile shells ship.
 */
export type RuntimeCapability =
  | 'systemNotification'
  | 'tray'
  | 'autostart'
  | 'secureStore'
  | 'windowFocus'
  | 'unreadBadge'
  | 'workspacePersistence'
  | 'globalShortcuts'
  | 'externalOpener';

export type CapabilityPlatform =
  | 'web'
  | 'desktop-macos'
  | 'desktop-windows'
  | 'mobile-ios'
  | 'mobile-android'
  | 'unknown';

const DESKTOP_CAPS: ReadonlySet<RuntimeCapability> = new Set([
  'systemNotification',
  'tray',
  'autostart',
  'secureStore',
  'windowFocus',
  'unreadBadge',
  'workspacePersistence',
  'globalShortcuts',
  'externalOpener',
]);

const WEB_CAPS: ReadonlySet<RuntimeCapability> = new Set(['externalOpener']);

export function resolveCapabilityPlatform(
  platformHint?: CapabilityPlatform | null,
): CapabilityPlatform {
  if (platformHint) return platformHint;
  if (!isTauri()) return 'web';
  if (typeof navigator === 'undefined') return 'unknown';
  const ua = navigator.userAgent.toLowerCase();
  if (ua.includes('mac os') || ua.includes('darwin')) return 'desktop-macos';
  if (ua.includes('windows')) return 'desktop-windows';
  if (ua.includes('android')) return 'mobile-android';
  if (ua.includes('iphone') || ua.includes('ipad') || ua.includes('ios')) return 'mobile-ios';
  return 'unknown';
}

export function hasCapability(
  cap: RuntimeCapability,
  platformHint?: CapabilityPlatform | null,
): boolean {
  const platform = resolveCapabilityPlatform(platformHint);
  if (platform === 'desktop-macos' || platform === 'desktop-windows') {
    return DESKTOP_CAPS.has(cap);
  }
  if (platform === 'mobile-ios' || platform === 'mobile-android') {
    return cap === 'systemNotification' || cap === 'externalOpener' || cap === 'secureStore';
  }
  return WEB_CAPS.has(cap);
}

export function isDesktopShellPlatform(platformHint?: CapabilityPlatform | null): boolean {
  const platform = resolveCapabilityPlatform(platformHint);
  return platform === 'desktop-macos' || platform === 'desktop-windows';
}
