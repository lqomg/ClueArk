import { useState } from 'react';
import { cn } from '@/lib/cn';

export type DevelopmentEvidenceImage = {
  feedItemId: string;
  url: string;
};

type Props = {
  images: DevelopmentEvidenceImage[];
  className?: string;
  /**
   * aside (default): small image right of text; home + topic timeline.
   * stack: short multi-image strip below body in detail.
   */
  layout?: 'stack' | 'aside';
  /** Tighter card in stack, looser in detail; aside ignores */
  density?: 'card' | 'detail';
};

/** Align with app `surfaceMedia`: contain on near-white gray pad */
const MEDIA_MAT = 'bg-[#fcfcfb]';

function isLikelyNoiseUrl(url: string): boolean {
  const u = url.trim();
  if (!u) return true;
  if (/\.(mp4|m3u8|webm|mov)(\?|#|$)/i.test(u)) return true;
  if (/video\.twimg\.com|amplify_video|tweet_video/i.test(u)) return true;
  if (/\/profile_images\//i.test(u)) return true;
  if (/_400x400\.(jpg|jpeg|png|webp)/i.test(u)) return true;
  return false;
}

function pickDisplayable(images: DevelopmentEvidenceImage[], limit: number): DevelopmentEvidenceImage[] {
  return (images ?? [])
    .filter((img) => Boolean(img?.url?.trim()) && !isLikelyNoiseUrl(img.url))
    .slice(0, limit);
}

/**
 * Development evidence images. aside=4:3 right; stack=strip below.
 */
export function DevelopmentEvidenceImages({
  images,
  className,
  layout = 'aside',
  density = 'card',
}: Props) {
  const list = pickDisplayable(images, layout === 'aside' ? 12 : 3);
  const [hidden, setHidden] = useState<Record<string, boolean>>({});
  const visible = list.filter((img) => !hidden[img.feedItemId]);
  if (!visible.length) return null;

  if (layout === 'aside') {
    const img = visible[0];
    const extra = Math.max(0, visible.length - 1);
    return (
      <div
        className={cn(
          'relative aspect-[4/3] w-24 shrink-0 overflow-hidden rounded-lg sm:w-[6.5rem]',
          MEDIA_MAT,
          className,
        )}
      >
        <img
          src={img.url}
          alt=""
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          className="size-full object-contain object-center"
          onError={() => setHidden((prev) => ({ ...prev, [img.feedItemId]: true }))}
        />
        {extra > 0 ? (
          <span className="pointer-events-none absolute bottom-1 right-1 rounded bg-black/55 px-1.5 py-0.5 text-[11px] font-medium leading-none tabular-nums text-white">
            +{extra}
          </span>
        ) : null}
      </div>
    );
  }

  // Detail strip: unobtrusive; contain + light pad
  const stripH = density === 'detail' ? 'h-28' : 'h-24';

  return (
    <div
      className={cn(
        'flex max-h-28 gap-1 overflow-hidden rounded-lg',
        stripH,
        MEDIA_MAT,
        density === 'detail' ? 'mt-5' : 'mt-3',
        className,
      )}
    >
      {visible.map((img) => (
        <img
          key={img.feedItemId}
          src={img.url}
          alt=""
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          className={cn('min-w-0 flex-1 object-contain object-center', stripH, MEDIA_MAT)}
          onError={() => setHidden((prev) => ({ ...prev, [img.feedItemId]: true }))}
        />
      ))}
    </div>
  );
}
