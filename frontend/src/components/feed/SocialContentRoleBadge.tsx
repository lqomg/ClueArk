import { useTranslation } from 'react-i18next';
import type { SocialContentRole } from '@/types/models';
import { socialContentRoleLabelKey } from '@/lib/socialContentRole';

type Props = {
  contentRole: SocialContentRole | null | undefined;
  className?: string;
};

export function SocialContentRoleBadge({ contentRole, className }: Props) {
  const { t } = useTranslation();
  const labelKey = socialContentRoleLabelKey(contentRole);

  if (!labelKey) return null;

  return (
    <span
      className={[
        'rounded-sm border border-ark-border/40 bg-ark-surface-high/35 px-1.5 py-0.5 text-[10px] text-ark-muted',
        className ?? '',
      ]
        .filter(Boolean)
        .join(' ')}
    >
      {t(labelKey)}
    </span>
  );
}
