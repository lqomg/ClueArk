import i18n from '@/i18n';
import { JOB_TYPES, type JobType } from '@/shared/constants';
import { jobTypeLabel } from '@/shared/constants/job-labels';

export const JOB_TYPE_CATEGORY_KEYS = ['ingest', 'intel', 'ops'] as const;

export type JobTypeCategory = (typeof JOB_TYPE_CATEGORY_KEYS)[number];

/** Admin console job type groups (matches ingest / intel / compensation / ops) */
export const JOB_TYPES_BY_CATEGORY: Record<JobTypeCategory, readonly JobType[]> = {
  ingest: ['source_poll', 'crawl_social', 'process_new_item', 'reindex_feed_embeddings'],
  intel: [
    'item_ready',
    'localize_developments',
    'send_push',
    'send_email',
    'reindex_monitor',
    'monitor_coverage_repair',
  ],
  ops: ['extract_evidence_image'],
};

const categorized = new Set(JOB_TYPE_CATEGORY_KEYS.flatMap((k) => JOB_TYPES_BY_CATEGORY[k]));
if (categorized.size !== JOB_TYPES.length || JOB_TYPES.some((t) => !categorized.has(t))) {
  throw new Error('JOB_TYPES_BY_CATEGORY must cover all JOB_TYPES exactly once');
}

export function jobTypeCategory(type: string): JobTypeCategory | undefined {
  for (const category of JOB_TYPE_CATEGORY_KEYS) {
    if ((JOB_TYPES_BY_CATEGORY[category] as readonly string[]).includes(type)) return category;
  }
  return undefined;
}

export function jobTypeCategoryLabel(category: JobTypeCategory): string {
  return i18n.t(`job.category.${category}`);
}

const CATEGORY_TAG_COLOR: Record<JobTypeCategory, string> = {
  ingest: 'blue',
  intel: 'purple',
  ops: 'cyan',
};

export function jobTypeCategoryTagColor(category: JobTypeCategory): string {
  return CATEGORY_TAG_COLOR[category];
}

export function jobTypeGroupedSelectOptions(): {
  label: string;
  options: { label: string; value: JobType }[];
}[] {
  return JOB_TYPE_CATEGORY_KEYS.filter((category) => JOB_TYPES_BY_CATEGORY[category].length > 0).map(
    (category) => ({
      label: jobTypeCategoryLabel(category),
      options: JOB_TYPES_BY_CATEGORY[category].map((type) => ({
        label: jobTypeLabel(type),
        value: type,
      })),
    }),
  );
}
