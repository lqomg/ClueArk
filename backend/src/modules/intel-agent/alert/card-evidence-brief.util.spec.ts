import { COLD_START } from './cold-start.defaults';
import { selectCardEvidenceBriefs } from './card-evidence-brief.util';

const primary = '507f1f77bcf86cd799439001';
const newer = '507f1f77bcf86cd799439002';
const older = '507f1f77bcf86cd799439003';
const sameSourceNew = '507f1f77bcf86cd799439004';
const current = '507f1f77bcf86cd799439011';
const sourceA = '507f1f77bcf86cd7994390a1';
const sourceB = '507f1f77bcf86cd7994390a2';
const sourceC = '507f1f77bcf86cd7994390a3';

function item(
  id: string,
  opts: { sourceId: string; publishedAt: string; title?: string; summary?: string; name?: string },
) {
  return {
    id,
    sourceId: opts.sourceId,
    title: opts.title ?? `title-${id}`,
    summary: opts.summary ?? `summary-${id}`,
    publishedAt: opts.publishedAt,
    sourceDisplayName: opts.name ?? `src-${opts.sourceId}`,
  };
}

describe('selectCardEvidenceBriefs', () => {
  it('excludes the current feed item and caps unique sources', () => {
    const extra = Array.from({ length: COLD_START.cardEvidenceBriefCap }, (_, i) => {
      const id = `507f1f77bcf86cd7994391${String(i).padStart(2, '0')}`;
      const sourceId = `507f1f77bcf86cd7994392${String(i).padStart(2, '0')}`;
      const day = String(20 - i).padStart(2, '0');
      return item(id, {
        sourceId,
        publishedAt: `2026-08-${day}T00:00:00.000Z`,
        name: `src-${i}`,
      });
    });
    const briefs = selectCardEvidenceBriefs({
      evidenceItemIds: [current, primary, ...extra.map((r) => r.id)],
      primaryEvidenceItemId: primary,
      excludeFeedItemId: current,
      items: [
        item(current, { sourceId: sourceA, publishedAt: '2026-08-21T00:00:00.000Z' }),
        item(primary, { sourceId: sourceB, publishedAt: '2026-08-01T00:00:00.000Z', name: 'primary-src' }),
        ...extra,
      ],
    });
    expect(briefs).toHaveLength(COLD_START.cardEvidenceBriefCap);
    expect(briefs.some((b) => b.title.includes(current))).toBe(false);
    expect(briefs[0]).toEqual(
      expect.objectContaining({
        sourceDisplayName: 'primary-src',
        publishedAt: '2026-08-01T00:00:00.000Z',
      }),
    );
    expect(briefs.slice(1).map((b) => b.publishedAt)).toEqual(
      extra.slice(0, COLD_START.cardEvidenceBriefCap - 1).map((r) => r.publishedAt),
    );
  });

  it('keeps primary over a newer item from the same source', () => {
    const briefs = selectCardEvidenceBriefs({
      evidenceItemIds: [primary, sameSourceNew, older],
      primaryEvidenceItemId: primary,
      excludeFeedItemId: current,
      items: [
        item(primary, {
          sourceId: sourceA,
          publishedAt: '2026-08-01T00:00:00.000Z',
          name: 'CNBC',
        }),
        item(sameSourceNew, {
          sourceId: sourceA,
          publishedAt: '2026-08-20T00:00:00.000Z',
          name: 'CNBC',
        }),
        item(older, {
          sourceId: sourceC,
          publishedAt: '2026-08-10T00:00:00.000Z',
          name: 'Hindu',
        }),
      ],
    });
    expect(briefs.map((b) => b.sourceDisplayName)).toEqual(['CNBC', 'Hindu']);
    expect(briefs[0].publishedAt).toBe('2026-08-01T00:00:00.000Z');
  });

  it('fills remaining slots newest-first after primary', () => {
    const briefs = selectCardEvidenceBriefs({
      evidenceItemIds: [older, newer, primary],
      primaryEvidenceItemId: primary,
      items: [
        item(older, { sourceId: sourceA, publishedAt: '2026-08-10T00:00:00.000Z', name: 'old' }),
        item(newer, { sourceId: sourceB, publishedAt: '2026-08-20T00:00:00.000Z', name: 'new' }),
        item(primary, { sourceId: sourceC, publishedAt: '2026-08-01T00:00:00.000Z', name: 'primary' }),
      ],
    });
    expect(briefs.map((b) => b.sourceDisplayName)).toEqual(['primary', 'new', 'old']);
  });

  it('clips title and quote and skips rows without a usable publishedAt', () => {
    const briefs = selectCardEvidenceBriefs({
      evidenceItemIds: [primary, newer],
      primaryEvidenceItemId: primary,
      items: [
        item(primary, {
          sourceId: sourceA,
          publishedAt: '2026-08-01T00:00:00.000Z',
          title: 't'.repeat(COLD_START.cardEvidenceTitleMax + 50),
          summary: 'q'.repeat(COLD_START.cardEvidenceQuoteMax + 50),
          name: 'S',
        }),
        {
          id: newer,
          sourceId: sourceB,
          title: 'bad',
          summary: 'no date',
          publishedAt: 'not-a-date',
        },
      ],
    });
    expect(briefs).toHaveLength(1);
    expect(briefs[0].title).toHaveLength(COLD_START.cardEvidenceTitleMax);
    expect(briefs[0].quote).toHaveLength(COLD_START.cardEvidenceQuoteMax);
  });
});
