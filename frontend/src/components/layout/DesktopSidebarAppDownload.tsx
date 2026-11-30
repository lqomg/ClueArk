import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { Smartphone } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import QRCode from 'qrcode';
import { cn } from '@/lib/cn';
import {
  DOWNLOAD_LINKS,
  getMobileDownloadPageUrl,
  resolveAppStoreHref,
} from '@/pages/public/discover/download-links';

type Props = {
  collapsed: boolean;
};

function useDownloadQrDataUrl(): string | null {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    let cancelled = false;
    void QRCode.toDataURL(getMobileDownloadPageUrl(), {
      margin: 1,
      width: 128,
      color: { dark: '#0F0F11', light: '#FFFFFF' },
      errorCorrectionLevel: 'M',
    })
      .then((url) => {
        if (!cancelled) setSrc(url);
      })
      .catch(() => {
        if (!cancelled) setSrc(null);
      });
    return () => {
      cancelled = true;
    };
  }, []);
  return src;
}

function DownloadLinks({ className }: { className?: string }) {
  const { t, i18n } = useTranslation();
  return (
    <div className={cn('flex flex-wrap gap-x-2 gap-y-0.5 text-[11px]', className)}>
      <a
        className="text-ark-muted underline-offset-2 hover:text-ark-text hover:underline"
        href={resolveAppStoreHref(i18n.language)}
        target="_blank"
        rel="noreferrer"
      >
        iOS
      </a>
      <span className="text-ark-border" aria-hidden>
        ·
      </span>
      <a
        className="text-ark-muted underline-offset-2 hover:text-ark-text hover:underline"
        href={DOWNLOAD_LINKS['google-play']}
        target="_blank"
        rel="noreferrer"
      >
        Google Play
      </a>
      <span className="text-ark-border" aria-hidden>
        ·
      </span>
      <a
        className="text-ark-muted underline-offset-2 hover:text-ark-text hover:underline"
        href={DOWNLOAD_LINKS['android-apk']}
        target="_blank"
        rel="noreferrer"
      >
        APK
      </a>
      <span className="text-ark-border" aria-hidden>
        ·
      </span>
      <Link
        to="/discover#download"
        className="text-ark-muted underline-offset-2 hover:text-ark-text hover:underline"
      >
        {t('nav.appDownloadMore')}
      </Link>
    </div>
  );
}

function QrBlock({ src, size }: { src: string | null; size: number }) {
  const { t } = useTranslation();
  if (!src) {
    return (
      <div
        className="shrink-0 rounded-md bg-ark-surface"
        style={{ width: size, height: size }}
        aria-hidden
      />
    );
  }
  return (
    <img
      src={src}
      width={size}
      height={size}
      alt={t('nav.appDownloadQrAlt')}
      className="shrink-0 rounded-md border border-ark-border bg-white p-0.5"
    />
  );
}

/** Sidebar footer: QR / link to mobile download */
export function DesktopSidebarAppDownload({ collapsed }: Props) {
  const { t } = useTranslation();
  const qrSrc = useDownloadQrDataUrl();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const popRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      const target = e.target as Node;
      if (rootRef.current?.contains(target) || popRef.current?.contains(target)) return;
      setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDoc);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDoc);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  if (collapsed) {
    const popover =
      open && typeof document !== 'undefined'
        ? createPortal(
            <div
              ref={popRef}
              role="dialog"
              aria-label={t('nav.appDownloadTitle')}
              className="fixed z-[95] w-56 overflow-hidden rounded-2xl border border-ark-border bg-ark-sidebar p-3 shadow-[0_16px_40px_rgba(0,0,0,0.12)]"
              style={{ left: 72, bottom: 72 }}
            >
              <div className="flex flex-col items-center gap-2">
                <QrBlock src={qrSrc} size={120} />
                <p className="text-center text-[12px] font-medium text-ark-text">
                  {t('nav.appDownloadTitle')}
                </p>
                <p className="text-center text-[11px] text-ark-muted">{t('nav.appDownloadHint')}</p>
                <DownloadLinks className="justify-center" />
              </div>
            </div>,
            document.body,
          )
        : null;

    return (
      <div ref={rootRef} className="border-t border-ark-border p-2">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          aria-label={t('nav.appDownloadTitle')}
          title={t('nav.appDownloadTitle')}
          className="inline-grid size-10 place-items-center self-center rounded-xl text-ark-muted transition hover:bg-ark-surface hover:text-ark-text"
        >
          <Smartphone className="size-4" strokeWidth={1.75} aria-hidden />
        </button>
        {popover}
      </div>
    );
  }

  return (
    <div className="border-t border-ark-border px-2.5 py-2.5">
      <div className="flex items-start gap-2.5 rounded-xl bg-ark-surface/60 px-2 py-2">
        <QrBlock src={qrSrc} size={72} />
        <div className="min-w-0 flex-1 pt-0.5">
          <p className="text-[12px] font-medium text-ark-text">{t('nav.appDownloadTitle')}</p>
          <p className="mt-0.5 text-[11px] leading-snug text-ark-muted">{t('nav.appDownloadHint')}</p>
          <DownloadLinks className="mt-1.5" />
        </div>
      </div>
    </div>
  );
}
