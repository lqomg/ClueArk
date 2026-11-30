import type { SourceImportResult } from '@/features/sources/api';

/** Aligns with backend sources-json-io.util SOURCES_JSON_IMPORT_MAX */
export const SOURCES_IMPORT_MAX = 2000;

export interface ImportStats {
  created: number;
  updated: number;
  skippedDuplicate: number;
  failedCount: number;
}

export function emptyImportStats(): ImportStats {
  return { created: 0, updated: 0, skippedDuplicate: 0, failedCount: 0 };
}

export function mergeImportStats(stats: ImportStats, result: SourceImportResult): ImportStats {
  return {
    created: stats.created + result.created,
    updated: stats.updated + result.updated,
    skippedDuplicate: stats.skippedDuplicate + result.skippedDuplicate,
    failedCount: stats.failedCount + result.failed.length,
  };
}

export function accumulateImportStats(stats: ImportStats, more: ImportStats): ImportStats {
  return {
    created: stats.created + more.created,
    updated: stats.updated + more.updated,
    skippedDuplicate: stats.skippedDuplicate + more.skippedDuplicate,
    failedCount: stats.failedCount + more.failedCount,
  };
}

export async function submitSourcesBatched(
  sources: unknown[],
  submit: (batch: unknown[]) => Promise<SourceImportResult>,
): Promise<ImportStats> {
  let stats = emptyImportStats();
  for (const batch of chunkSources(sources, SOURCES_IMPORT_MAX)) {
    stats = mergeImportStats(stats, await submit(batch));
  }
  return stats;
}

export function extractSourcesFromImportBody(body: unknown): unknown[] {
  if (Array.isArray(body)) return body;
  if (body && typeof body === 'object') {
    const src = (body as { sources?: unknown }).sources;
    if (Array.isArray(src)) return src;
  }
  throw new Error('invalid_shape');
}

export async function readSourcesFromJsonFile(file: File): Promise<unknown[]> {
  const text = await file.text();
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error('invalid_json');
  }
  return extractSourcesFromImportBody(parsed);
}

export function extractSourcesFromImportText(text: string): unknown[] {
  const trimmed = text.trim();
  if (!trimmed) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    throw new Error('invalid_json');
  }
  return extractSourcesFromImportBody(parsed);
}

export function chunkSources<T>(items: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size));
  }
  return chunks;
}
