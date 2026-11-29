import type { WebTranslationKey } from '@/i18n/locales/en';
import type { PublicMonitorCategory } from '@/types/models';

export const PUBLIC_CATEGORY_KEYS: Record<PublicMonitorCategory, WebTranslationKey> = {
  person: 'public.categoryPerson',
  company: 'public.categoryCompany',
  policy: 'public.categoryPolicy',
  technology: 'public.categoryTechnology',
  business: 'public.categoryBusiness',
  event: 'public.categoryEvent',
  other: 'public.categoryOther',
};

export const PUBLIC_CATEGORY_ORDER: PublicMonitorCategory[] = [
  'person',
  'company',
  'policy',
  'technology',
  'business',
  'event',
  'other',
];

export const PUBLIC_CATEGORY_TONES: Record<PublicMonitorCategory, string> = {
  person: 'bg-orange-100 text-orange-800',
  company: 'bg-indigo-100 text-indigo-700',
  policy: 'bg-emerald-100 text-emerald-700',
  technology: 'bg-sky-100 text-sky-700',
  business: 'bg-amber-100 text-amber-700',
  event: 'bg-rose-100 text-rose-700',
  other: 'bg-neutral-200/70 text-neutral-700',
};
