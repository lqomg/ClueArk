import i18n from '@/i18n';

export const PUBLIC_CATEGORY_VALUES = [
  'person',
  'company',
  'policy',
  'technology',
  'business',
  'event',
  'other',
] as const;

export type AdminPublicCategoryValue = (typeof PUBLIC_CATEGORY_VALUES)[number];

export function publicCategoryOptions(): Array<{ label: string; value: AdminPublicCategoryValue }> {
  return PUBLIC_CATEGORY_VALUES.map((value) => ({
    value,
    label: i18n.t(`official.category.${value}`),
  }));
}

/** @deprecated Use publicCategoryOptions() */
export const PUBLIC_CATEGORY_OPTIONS = PUBLIC_CATEGORY_VALUES.map((value) => ({
  value,
  get label() {
    return i18n.t(`official.category.${value}`);
  },
}));

export function publicCategoryLabel(value: string | undefined | null): string {
  if (value && (PUBLIC_CATEGORY_VALUES as readonly string[]).includes(value)) {
    return i18n.t(`official.category.${value}`);
  }
  return i18n.t('official.category.other');
}
