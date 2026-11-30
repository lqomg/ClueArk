import type { LucideIcon } from 'lucide-react';
import { Bell, Compass, FolderKanban, Home, User } from 'lucide-react';
import type { WebTranslationKey } from '@/i18n/locales/en';

export type AppNavItem = {
  id: string;
  to: string;
  end?: boolean;
  icon: LucideIcon;
  labelKey: WebTranslationKey;
  /** Whether desktop sidebar shows item */
  desktop?: boolean;
  /** Desktop sidebar slot: primary nav or footer */
  desktopSlot?: 'main' | 'end';
  /** Whether mobile tab bar shows item */
  mobile?: boolean;
  match?: (pathname: string) => boolean;
  badge?: 'notifications';
};

export const APP_NAV_ITEMS: AppNavItem[] = [
  {
    id: 'home',
    to: '/app/home',
    end: true,
    icon: Home,
    labelKey: 'nav.home',
    desktop: true,
    mobile: true,
  },
  {
    id: 'explore',
    to: '/app/explore',
    end: true,
    icon: Compass,
    labelKey: 'nav.explore',
    desktop: true,
    mobile: true,
    match: (pathname) => pathname === '/app/explore' || pathname.startsWith('/app/explore/'),
  },
  {
    id: 'myTopics',
    to: '/app/my-topics',
    end: true,
    icon: FolderKanban,
    labelKey: 'nav.myTopics',
    desktop: true,
    mobile: true,
    match: (pathname) => pathname === '/app/my-topics' || pathname.startsWith('/app/my-topics/'),
  },
  {
    id: 'notifications',
    to: '/app/notifications',
    end: true,
    icon: Bell,
    labelKey: 'nav.notifications',
    desktop: false,
    mobile: true,
    badge: 'notifications',
    match: (pathname) => pathname === '/app/notifications' || pathname.startsWith('/app/notifications/'),
  },
  {
    id: 'me',
    to: '/app/me',
    end: true,
    icon: User,
    labelKey: 'nav.profile',
    desktop: false,
    mobile: true,
  },
];
