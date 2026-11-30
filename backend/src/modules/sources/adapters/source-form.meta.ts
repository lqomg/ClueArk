import type { SourceKind } from '../source-kind';

/** Lightweight form descriptors for admin / docs (not a full UI schema). */
export type SourceFormMeta = {
  kind: SourceKind;
  labelKey: string;
  /** Job type string kept for Bull/Mongo compatibility */
  jobType: 'source_poll' | 'crawl_social';
  requiresExternalConfig: boolean;
  notes?: string;
};
