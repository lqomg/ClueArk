/**
 * Monitor semantic facets + admission term helpers (legacy genome removed; hard-match uses entities/keywords).
 */

export const SEMANTIC_FACET_KINDS = ['intent', 'event', 'entity'] as const;
export type SemanticFacetKind = (typeof SEMANTIC_FACET_KINDS)[number];

export type MonitorSemanticFacet = {
  kind: SemanticFacetKind;
  text: string;
};

export function normalizeSemanticFacets(raw: unknown): MonitorSemanticFacet[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const result: MonitorSemanticFacet[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const row = item as Record<string, unknown>;
    const kind = String(row.kind ?? '').trim();
    const text = String(row.text ?? '').trim();
    if (!(SEMANTIC_FACET_KINDS as readonly string[]).includes(kind) || !text) continue;
    const key = `${kind}:${text.toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    result.push({ kind: kind as SemanticFacetKind, text: text.slice(0, 500) });
    if (result.length >= 6) break;
  }
  return result;
}

function uniqueTrimmed(values: unknown, max: number): string[] {
  if (!Array.isArray(values)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of values) {
    const t = String(raw ?? '').trim();
    if (!t) continue;
    const key = t.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(t.slice(0, 80));
    if (out.length >= max) break;
  }
  return out;
}

/**
 * Admission term set: entities open the gate via hard match; keywords still normalized for other paths,
 * but decideAdmission hard match no longer uses keywords.
 */
export function resolveAdmissionTerms(input: {
  entities?: unknown;
  keywords?: unknown;
}): { entities: string[]; keywords: string[] } {
  return {
    entities: uniqueTrimmed(input.entities, 40),
    keywords: [],
  };
}
