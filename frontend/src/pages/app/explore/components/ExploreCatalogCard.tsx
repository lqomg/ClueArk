import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import type { OfficialCatalogItem } from '@/types/models';
import { PUBLIC_CATEGORY_KEYS } from '@/pages/public/discover/constants';
import { cn } from '@/lib/cn';

type Props = {
  item: OfficialCatalogItem;
  subscribing: boolean;
  onSubscribe: () => void;
};

export function ExploreCatalogCard({ item, subscribing, onSubscribe }: Props) {
  const { t } = useTranslation();
  const cover = item.coverImageUrl.trim();
  const desc = item.description.trim() || item.topicPrompt.trim();
  const href = `/app/topics/${encodeURIComponent(item.id)}`;

  return (
    <article className="group flex h-full flex-col overflow-hidden rounded-2xl border border-ark-border bg-ark-surface transition hover:border-neutral-300 hover:shadow-[0_8px_24px_rgba(15,23,42,0.06)]">
      <Link to={href} className="relative block aspect-[32/9] overflow-hidden bg-neutral-100">
        {cover ? (
          <img
            src={cover}
            alt=""
            className="size-full object-cover object-center opacity-95"
            loading="lazy"
          />
        ) : (
          <span
            className="flex size-full items-center justify-center bg-gradient-to-br from-neutral-100 to-neutral-200 text-[22px] font-semibold text-neutral-400"
            aria-hidden
          >
            {(item.title || '?').slice(0, 1)}
          </span>
        )}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-2/5 bg-gradient-to-t from-black/35 to-transparent" />
        <div className="absolute bottom-2 left-2.5 flex flex-wrap items-center gap-1.5">
          <span className="rounded-full bg-white/92 px-2 py-0.5 text-[10px] font-medium text-neutral-800 backdrop-blur-sm">
            {t(PUBLIC_CATEGORY_KEYS[item.publicCategory])}
          </span>
          {item.newLast24h > 0 ? (
            <span className="rounded-full bg-black/50 px-2 py-0.5 text-[10px] font-medium text-white backdrop-blur-sm">
              {t('monitors.official.metric24h', { count: item.newLast24h })}
            </span>
          ) : null}
        </div>
      </Link>

      <div className="flex flex-1 flex-col px-4 pb-4 pt-3.5">
        <h2 className="text-[15px] font-semibold leading-snug tracking-tight text-ark-text">
          <Link to={href} className="hover:underline hover:underline-offset-2">
            {item.title}
          </Link>
        </h2>

        {desc ? (
          <p className="mt-1.5 line-clamp-2 text-[12.5px] leading-relaxed text-ark-muted">{desc}</p>
        ) : null}

        <div className="mt-auto flex items-center gap-2 pt-4">
          {item.subscribed ? (
            <>
              <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-[12px] font-medium text-emerald-700">
                {t('monitors.official.subscribed')}
              </span>
              <Link
                to={href}
                className={cn(
                  'ml-auto inline-flex h-8 items-center rounded-full border border-ark-border px-3',
                  'text-[12.5px] font-medium text-ark-text transition hover:bg-ark-surface-high',
                )}
              >
                {t('monitors.official.open')}
              </Link>
            </>
          ) : (
            <>
              <button
                type="button"
                disabled={subscribing}
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  onSubscribe();
                }}
                className="btn-primary h-8 rounded-full px-3.5 text-[12.5px] font-medium disabled:opacity-50"
              >
                {subscribing ? t('common.loading') : t('monitors.official.subscribe')}
              </button>
              <Link
                to={href}
                className="ml-auto text-[12.5px] font-medium text-ark-muted underline-offset-2 hover:text-ark-text hover:underline"
              >
                {t('monitors.official.open')}
              </Link>
            </>
          )}
        </div>
      </div>
    </article>
  );
}
