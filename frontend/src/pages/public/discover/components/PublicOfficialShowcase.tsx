import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, ArrowUpRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { listOfficialCatalog } from '@/api/monitors';
import {
  formatDevelopmentListTime,
  getDeviceTimeZone,
  normalizeUserTimeZone,
} from '@/lib/datetime';
import { useAuthStore } from '@/stores/authStore';
import type { OfficialCatalogItem } from '@/types/models';
import { PUBLIC_CATEGORY_KEYS } from '../constants';

const CARD_GAP_PX = 16;
/** Continuous scroll speed (px/s); brief pause on arrow click */
const AUTO_PX_PER_SEC = 18;

/** Marketing official topics: single slow row in 1120 column (no drag) */
export function PublicOfficialShowcase() {
  const { t, i18n } = useTranslation();
  const accountTz = useAuthStore((s) => s.user?.timeZone);
  const timeZone = normalizeUserTimeZone(accountTz || getDeviceTimeZone());
  const [items, setItems] = useState<OfficialCatalogItem[] | null>(null);
  const trackRef = useRef<HTMLUListElement>(null);
  const offsetRef = useRef(0);
  const pausedRef = useRef(false);
  const resumeTimerRef = useRef<number | null>(null);

  const pauseAuto = (resumeAfterMs?: number) => {
    pausedRef.current = true;
    if (resumeTimerRef.current != null) {
      window.clearTimeout(resumeTimerRef.current);
      resumeTimerRef.current = null;
    }
    if (resumeAfterMs != null) {
      resumeTimerRef.current = window.setTimeout(() => {
        pausedRef.current = false;
        resumeTimerRef.current = null;
      }, resumeAfterMs);
    }
  };

  const applyOffset = (px: number) => {
    const track = trackRef.current;
    if (!track) return;
    const loopWidth = track.scrollWidth / 2;
    if (loopWidth > 0) {
      let next = px % loopWidth;
      if (next < 0) next += loopWidth;
      offsetRef.current = next;
    } else {
      offsetRef.current = px;
    }
    track.style.transform = `translate3d(${-offsetRef.current}px,0,0)`;
  };

  useEffect(() => {
    let cancelled = false;
    // Refetch after language change; catalog copy via Accept-Language / x-lang
    setItems(null);
    void listOfficialCatalog()
      .then((rows) => {
        if (cancelled) return;
        const ranked = [...rows].sort((a, b) => b.newLast24h - a.newLast24h);
        setItems(ranked);
      })
      .catch(() => {
        if (!cancelled) setItems([]);
      });
    return () => {
      cancelled = true;
    };
  }, [i18n.language]);

  useEffect(() => {
    if (!items?.length || items.length < 2) return;
    const reduceMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduceMotion) return;

    let raf = 0;
    let lastTs = 0;
    raf = window.requestAnimationFrame(() => {
      applyOffset(0);
      const tick = (ts: number) => {
        raf = window.requestAnimationFrame(tick);
        if (pausedRef.current) {
          lastTs = 0;
          return;
        }
        if (!lastTs) {
          lastTs = ts;
          return;
        }
        const dt = Math.min(0.064, (ts - lastTs) / 1000);
        lastTs = ts;
        applyOffset(offsetRef.current + AUTO_PX_PER_SEC * dt);
      };
      raf = window.requestAnimationFrame(tick);
    });

    return () => {
      window.cancelAnimationFrame(raf);
      if (resumeTimerRef.current != null) {
        window.clearTimeout(resumeTimerRef.current);
        resumeTimerRef.current = null;
      }
    };
  }, [items]);

  const scrollByCard = (dir: -1 | 1) => {
    pauseAuto(1600);
    const card = trackRef.current?.querySelector<HTMLElement>('[data-topic-card]');
    const step = (card?.offsetWidth ?? 320) + CARD_GAP_PX;
    applyOffset(offsetRef.current + dir * step);
  };

  if (items !== null && items.length === 0) return null;

  return (
    <section id="official-topics" className="scroll-mt-28">
      <div className="flex items-end justify-between gap-3">
        <h2 className="text-[16px] font-semibold tracking-tight text-neutral-900 sm:text-[17px]">
          {t('public.officialEyebrow')}
        </h2>
        <Link
          to="/app/explore"
          className="inline-flex shrink-0 items-center gap-1 text-[12.5px] font-medium text-neutral-500 transition hover:text-neutral-900"
        >
          {t('public.officialViewAll')}
          <ArrowUpRight className="size-3.5" aria-hidden />
        </Link>
      </div>

      <div className="relative mt-4 w-full sm:mt-5">
        {items !== null && items.length > 1 ? (
          <>
            <button
              type="button"
              aria-label={t('public.officialPrev')}
              onClick={() => scrollByCard(-1)}
              className="absolute left-0 top-[42%] z-10 hidden size-9 -translate-x-[calc(100%+0.5rem)] -translate-y-1/2 items-center justify-center rounded-full bg-neutral-900 text-white shadow-md transition hover:bg-neutral-800 sm:inline-flex"
            >
              <ArrowLeft className="size-4" aria-hidden />
            </button>
            <button
              type="button"
              aria-label={t('public.officialNext')}
              onClick={() => scrollByCard(1)}
              className="absolute right-0 top-[42%] z-10 hidden size-9 translate-x-[calc(100%+0.5rem)] -translate-y-1/2 items-center justify-center rounded-full bg-neutral-900 text-white shadow-md transition hover:bg-neutral-800 sm:inline-flex"
            >
              <ArrowRight className="size-4" aria-hidden />
            </button>
          </>
        ) : null}

        <div className="overflow-hidden" aria-busy={items === null}>
          <ul
            ref={trackRef}
            className="flex w-max gap-4 will-change-transform"
            aria-label={t('public.officialEyebrow')}
          >
            {items === null
              ? Array.from({ length: 4 }, (_, i) => (
                  <li
                    key={i}
                    className="h-[280px] w-[min(82vw,300px)] shrink-0 animate-pulse rounded-2xl border border-neutral-100 bg-neutral-50 sm:w-[320px] lg:w-[360px]"
                  />
                ))
              : [...items, ...items].map((item, index) => {
                  const cover = item.coverImageUrl.trim();
                  const recent = (item.recentDevelopments ?? []).slice(0, 3);
                  const desc =
                    recent.length === 0
                      ? item.description.trim() || item.topicPrompt.trim()
                      : '';
                  const isClone = index >= items.length;
                  return (
                    <li
                      key={`${item.id}-${index}`}
                      data-topic-card
                      className="w-[min(82vw,300px)] shrink-0 sm:w-[320px] lg:w-[360px]"
                      aria-hidden={isClone || undefined}
                    >
                      <Link
                        to={`/app/topics/${encodeURIComponent(item.id)}`}
                        tabIndex={isClone ? -1 : undefined}
                        className="group flex h-full flex-col overflow-hidden rounded-2xl border border-neutral-100 bg-white transition hover:border-neutral-300 hover:shadow-[0_8px_24px_rgba(15,23,42,0.06)]"
                      >
                        <div className="relative aspect-[32/9] overflow-hidden bg-neutral-100">
                          {cover ? (
                            <img
                              src={cover}
                              alt=""
                              className="size-full object-cover object-center"
                              loading="lazy"
                              decoding="async"
                            />
                          ) : (
                            <span
                              className="flex size-full items-center justify-center bg-gradient-to-br from-neutral-100 to-neutral-200 text-[20px] font-semibold text-neutral-400"
                              aria-hidden
                            >
                              {(item.title || '?').slice(0, 1)}
                            </span>
                          )}
                          <div className="absolute bottom-2 left-2.5 flex flex-wrap items-center gap-1.5">
                            <span className="rounded-full bg-white/90 px-2 py-0.5 text-[10px] font-medium text-neutral-800 backdrop-blur-sm">
                              {t(PUBLIC_CATEGORY_KEYS[item.publicCategory])}
                            </span>
                            {item.newLast24h > 0 ? (
                              <span className="rounded-full bg-black/50 px-2 py-0.5 text-[10px] font-medium text-white backdrop-blur-sm">
                                {t('monitors.official.metric24h', { count: item.newLast24h })}
                              </span>
                            ) : null}
                          </div>
                        </div>
                        <div className="flex flex-1 flex-col px-4 pb-4 pt-3.5">
                          <p className="text-[14px] font-medium leading-5 tracking-[-0.01em] text-neutral-900 group-hover:underline group-hover:underline-offset-2">
                            {item.title}
                          </p>
                          {recent.length > 0 ? (
                            <ul className="mt-3 space-y-2.5 border-t border-neutral-100 pt-3">
                              {recent.map((dev) => {
                                const stamp = String(dev.timelineAt ?? '').trim();
                                const precision =
                                  dev.timePrecision === 'day' ? 'day' : 'instant';
                                const when = stamp
                                  ? formatDevelopmentListTime(stamp, timeZone, precision)
                                  : null;
                                return (
                                  <li key={dev.id} className="min-w-0">
                                    {when ? (
                                      <time
                                        dateTime={stamp}
                                        title={when.absolute || undefined}
                                        className="block text-[11px] font-medium tabular-nums leading-none text-neutral-400"
                                      >
                                        {when.display}
                                      </time>
                                    ) : null}
                                    <p
                                      className={`line-clamp-2 text-[12.5px] leading-snug text-neutral-600 ${when ? 'mt-1' : ''}`}
                                    >
                                      {dev.title}
                                    </p>
                                  </li>
                                );
                              })}
                            </ul>
                          ) : desc ? (
                            <p className="mt-1.5 line-clamp-2 text-[12.5px] leading-relaxed text-neutral-500">
                              {desc}
                            </p>
                          ) : null}
                        </div>
                      </Link>
                    </li>
                  );
                })}
          </ul>
        </div>
      </div>
    </section>
  );
}
