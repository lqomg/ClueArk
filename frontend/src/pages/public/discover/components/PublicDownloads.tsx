import { Download } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { WebTranslationKey } from '@/i18n/locales/en';
import { DOWNLOAD_LINKS, resolveAppStoreHref } from '../download-links';

type BrandIconProps = {
  className?: string;
  style?: React.CSSProperties;
};

/** Platform brand graphics (Lucide dropped brands; paths from legacy marketing site) */
function AppleIcon({ className, style }: BrandIconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} style={style} aria-hidden="true">
      <path d="M16.365 12.23c-.025-2.51 2.048-3.715 2.14-3.772-1.166-1.705-2.98-1.94-3.621-1.966-1.542-.156-3.01.907-3.792.907-.782 0-1.99-.884-3.274-.86-1.685.025-3.236.98-4.102 2.486-1.75 3.035-.447 7.53 1.257 9.992.833 1.206 1.825 2.556 3.13 2.507 1.255-.05 1.73-.81 3.248-.81 1.517 0 1.944.81 3.274.785 1.353-.025 2.21-1.23 3.036-2.44.955-1.395 1.348-2.746 1.372-2.815-.03-.013-2.63-1.01-2.668-4.014zm-2.5-7.4c.693-.84 1.16-2.01 1.032-3.175-1 .04-2.21.666-2.926 1.505-.642.745-1.204 1.933-1.053 3.074 1.113.086 2.254-.566 2.947-1.404z" />
    </svg>
  );
}

function AndroidIcon({ className, style }: BrandIconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} style={style} aria-hidden="true">
      <path d="M17.6 9.48 19.44 6.3a.64.64 0 0 0-.26-.85.64.64 0 0 0-.83.22l-1.88 3.24a11.43 11.43 0 0 0-8.94 0L5.65 5.67a.64.64 0 0 0-.87-.2c-.28.18-.37.54-.2.83L6.4 9.48A10.78 10.78 0 0 0 1 18h22a10.78 10.78 0 0 0-5.4-8.52ZM7 15.25a1.25 1.25 0 1 1 0-2.5 1.25 1.25 0 0 1 0 2.5Zm10 0a1.25 1.25 0 1 1 0-2.5 1.25 1.25 0 0 1 0 2.5Z" />
    </svg>
  );
}

function WindowsIcon({ className, style }: BrandIconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} style={style} aria-hidden="true">
      <path d="M3 3.15h8.1v8.1H3V3.15Zm9.9 0H21v8.1h-8.1V3.15ZM3 12.75h8.1V21H3v-8.25Zm9.9 0H21V21h-8.1v-8.25Z" />
    </svg>
  );
}

type DownloadAction = {
  label: WebTranslationKey;
  href: string;
  primary?: boolean;
  /** Resolve App Store href by locale/device at render via resolveAppStoreHref */
  appStore?: boolean;
};

type PlatformCard = {
  name: string;
  note: WebTranslationKey;
  icon: (props: BrandIconProps) => React.ReactNode;
  iconColor: string;
  iconClass: string;
  actions: DownloadAction[];
};

const PLATFORMS: PlatformCard[] = [
  {
    name: 'iOS',
    note: 'public.downloadIosNote',
    icon: AppleIcon,
    iconColor: '#171717',
    iconClass: 'size-5 sm:size-7',
    actions: [
      { label: 'public.downloadAppStore', href: DOWNLOAD_LINKS.ios, primary: true, appStore: true },
    ],
  },
  {
    name: 'Android',
    note: 'public.downloadAndroidNote',
    icon: AndroidIcon,
    iconColor: '#34A853',
    iconClass: 'size-6 sm:size-9',
    actions: [
      { label: 'public.downloadGooglePlay', href: DOWNLOAD_LINKS['google-play'], primary: true },
      { label: 'public.downloadApk', href: DOWNLOAD_LINKS['android-apk'] },
    ],
  },
  {
    name: 'Windows',
    note: 'public.downloadWindowsNote',
    icon: WindowsIcon,
    iconColor: '#0078D4',
    iconClass: 'size-5 sm:size-6',
    actions: [
      { label: 'public.downloadWindowsExe', href: DOWNLOAD_LINKS.windows, primary: true },
      { label: 'public.downloadMsi', href: DOWNLOAD_LINKS['windows-msi'] },
    ],
  },
  {
    name: 'macOS',
    note: 'public.downloadMacosNote',
    icon: AppleIcon,
    iconColor: '#171717',
    iconClass: 'size-5 sm:size-7',
    actions: [{ label: 'public.downloadMacosBtn', href: DOWNLOAD_LINKS.macos, primary: true }],
  },
];

function actionHref(action: DownloadAction, language: string): string {
  return action.appStore ? resolveAppStoreHref(language) : action.href;
}

export function PublicDownloads() {
  const { t, i18n } = useTranslation();

  return (
    <section id="download" className="mx-auto mt-10 w-full max-w-[1120px] scroll-mt-28 sm:mt-14 sm:scroll-mt-24">
      <div className="mb-4 sm:mb-6">
        <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-neutral-400 sm:text-[12px]">
          {t('public.downloadEyebrow')}
        </p>
        <h2 className="mt-1.5 text-[17px] font-semibold tracking-tight text-neutral-900 sm:mt-2 sm:text-[20px]">
          {t('public.downloadTitle')}
        </h2>
        <p className="mt-1 text-[13px] text-neutral-500 sm:mt-1.5 sm:text-[14px]">
          {t('public.downloadSubtitle')}
        </p>
      </div>

      {/* Small screens: compact rows, not full-viewport cards */}
      <ul className="divide-y divide-neutral-100 overflow-hidden rounded-2xl border border-neutral-100 bg-white sm:hidden">
        {PLATFORMS.map((platform) => {
          const Icon = platform.icon;
          return (
            <li key={platform.name} className="flex flex-col gap-2.5 px-3.5 py-3">
              <div className="flex items-center gap-3">
                <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-xl bg-[#F7F7F5]">
                  <Icon className={platform.iconClass} style={{ color: platform.iconColor }} />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-[14px] font-semibold text-neutral-950">{platform.name}</p>
                  <p className="truncate text-[12px] text-neutral-500">{t(platform.note)}</p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2 pl-12">
                {platform.actions.map((action) => (
                  <a
                    key={action.label}
                    href={actionHref(action, i18n.language)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={
                      action.primary
                        ? 'btn-primary inline-flex min-h-9 flex-1 items-center justify-center gap-1 rounded-full px-3 text-[12px] font-medium'
                        : 'inline-flex min-h-9 flex-1 items-center justify-center gap-1 rounded-full border border-neutral-200 bg-white px-3 text-[12px] font-medium text-neutral-800'
                    }
                  >
                    <Download className="size-3.5 shrink-0" aria-hidden />
                    <span className="truncate">{t(action.label)}</span>
                  </a>
                ))}
              </div>
            </li>
          );
        })}
      </ul>

      {/* ≥sm: two-column cards, tighter padding */}
      <div className="hidden gap-4 sm:grid sm:grid-cols-2">
        {PLATFORMS.map((platform) => {
          const Icon = platform.icon;
          return (
            <article
              key={platform.name}
              className="flex flex-col rounded-2xl bg-[#F7F7F5] p-5 transition duration-200 hover:-translate-y-0.5 hover:bg-[#F1F1EE] hover:shadow-[0_16px_40px_-20px_rgba(0,0,0,0.35)] lg:p-6"
            >
              <span className="inline-flex size-12 items-center justify-center rounded-2xl bg-white shadow-[0_1px_3px_rgba(0,0,0,0.08)]">
                <Icon className={platform.iconClass} style={{ color: platform.iconColor }} />
              </span>
              <h3 className="mt-4 text-[17px] font-semibold text-neutral-950">{platform.name}</h3>
              <p className="mt-1 text-[13px] leading-5 text-neutral-500">{t(platform.note)}</p>
              <div className="mt-auto flex flex-col gap-2 pt-4">
                {platform.actions.map((action) => (
                  <a
                    key={action.label}
                    href={actionHref(action, i18n.language)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={
                      action.primary
                        ? 'btn-primary inline-flex min-h-10 items-center justify-center gap-1.5 rounded-full px-4 text-[13px] font-medium'
                        : 'inline-flex min-h-10 items-center justify-center gap-1.5 rounded-full bg-white px-4 text-[13px] font-medium text-neutral-800 shadow-[0_1px_2px_rgba(0,0,0,0.06)] transition hover:text-neutral-950'
                    }
                  >
                    <Download className="size-4" aria-hidden />
                    {t(action.label)}
                  </a>
                ))}
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
