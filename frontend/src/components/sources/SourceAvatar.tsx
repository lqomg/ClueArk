import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

const SIZE_BOX: Record<'xs' | 'sm' | 'md' | 'lg', string> = {
  xs: 'h-4 w-4 min-h-4 min-w-4 text-[9px]',
  sm: 'h-8 w-8 min-h-8 min-w-8 text-[11px]',
  md: 'h-10 w-10 min-h-10 min-w-10 text-sm',
  lg: 'h-12 w-12 min-h-12 min-w-12 text-base',
};

function firstGlyph(name: string): string {
  const t = name.trim();
  if (!t) return '?';
  const ch = [...t][0]!;
  return /[a-z]/i.test(ch) ? ch.toUpperCase() : ch;
}

export function SourceAvatar({
  name,
  avatarUrl,
  size = 'md',
  className = '',
}: {
  name: string;
  /** Same-site relative path; fallback to initial avatar on error */
  avatarUrl?: string | null;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
}) {
  const { t } = useTranslation();
  const [imgBroken, setImgBroken] = useState(false);
  const url = (avatarUrl ?? '').trim();
  const displayName = name.trim() || t('sources.unnamed');

  useEffect(() => {
    setImgBroken(false);
  }, [url]);

  const letter = firstGlyph(name);
  const shell = `relative inline-flex shrink-0 overflow-hidden rounded-full bg-ark-surface-high ring-1 ring-ark-border/40 ${SIZE_BOX[size]} items-center justify-center font-black tracking-tight ${className}`;

  if (url && !imgBroken) {
    return (
      <div className={shell} title={displayName} role="img" aria-label={displayName}>
        <img
          src={url}
          alt=""
          className="absolute inset-0 size-full object-cover"
          loading="lazy"
          decoding="async"
          onError={() => setImgBroken(true)}
        />
      </div>
    );
  }

  return (
    <div className={shell} title={displayName} role="img" aria-label={displayName}>
      <span
        aria-hidden
        className="select-none text-ark-text"
      >
        {letter}
      </span>
    </div>
  );
}
