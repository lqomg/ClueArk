import type { SocialContentRole } from '@/types/models';

export type SocialContentRoleLabelKey =
  | 'feed.contentRole.authoredText'
  | 'feed.contentRole.authoredWithLink'
  | 'feed.contentRole.sharedLink'
  | 'feed.contentRole.quote'
  | 'feed.contentRole.repost'
  | 'feed.contentRole.reply'
  | 'feed.contentRole.mediaOnly';

const SOCIAL_CONTENT_ROLE_LABELS: Partial<Record<SocialContentRole, SocialContentRoleLabelKey>> = {
  authored_text: 'feed.contentRole.authoredText',
  authored_with_link: 'feed.contentRole.authoredWithLink',
  shared_link: 'feed.contentRole.sharedLink',
  quote: 'feed.contentRole.quote',
  repost: 'feed.contentRole.repost',
  reply: 'feed.contentRole.reply',
  media_only: 'feed.contentRole.mediaOnly',
};

export function socialContentRoleLabelKey(
  contentRole: SocialContentRole | null | undefined,
): SocialContentRoleLabelKey | null {
  return contentRole ? SOCIAL_CONTENT_ROLE_LABELS[contentRole] ?? null : null;
}
