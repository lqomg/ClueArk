import { useTranslation } from 'react-i18next';
import { Link, type LinkProps } from 'react-router-dom';
import { cn } from '@/lib/cn';

/** On light backgrounds use full mark with dark plate; avoid /clueark-mark.svg (cream transparent, invisible on white). */
const BRAND_ICON = '/clueark-icon.svg';

const variants = {
  sidebar: {
    gap: 'gap-1.5',
    text: 'brand-lockup whitespace-nowrap text-[1.02rem] font-semibold tracking-[0.03em]',
    imgClass: 'h-6 w-6 rounded-[6px]',
    iconOnly: false,
    src: BRAND_ICON,
  },
  auth: {
    gap: 'gap-2.5',
    text: 'brand-lockup text-[22px] font-semibold tracking-wide',
    imgClass: 'h-9 w-9 shrink-0 rounded-[10px]',
    iconOnly: false,
    src: BRAND_ICON,
  },
  compact: {
    gap: 'gap-1.5',
    text: 'brand-lockup text-sm font-semibold tracking-wide',
    imgClass: 'h-6 w-6 shrink-0 rounded-[6px]',
    iconOnly: false,
    src: BRAND_ICON,
  },
  icon: {
    gap: 'gap-0',
    text: '',
    imgClass: 'h-6 w-6 shrink-0 rounded-[6px]',
    iconOnly: true,
    src: BRAND_ICON,
  },
} as const;

export type ProductMarkVariant = keyof typeof variants;

export function ProductMark({
  variant,
  to,
  className,
}: {
  variant: ProductMarkVariant;
  to: LinkProps['to'];
  className?: string;
}) {
  const { t } = useTranslation();
  const v = variants[variant];
  const imgSize = variant === 'auth' ? 36 : 24;
  return (
    <Link
      to={to}
      aria-label={t('brand.ariaLabel')}
      title={t('brand.ariaLabel')}
      className={cn('inline-flex items-center transition-all hover:opacity-90', v.gap, className)}
    >
      <img
        src={v.src}
        alt=""
        width={imgSize}
        height={imgSize}
        className={v.imgClass}
        decoding="async"
      />
      {v.iconOnly ? null : (
        <span className={v.text}>
          {t('brand.nameLeading')}
          {t('brand.nameAccent')}
        </span>
      )}
    </Link>
  );
}
