import { buildEditorEvidencePack, clipDevelopmentBlurb } from './development-evidence-pack.util';

function row(
  id: string,
  opts: { title?: string; summary?: string; timelineAt?: string; mergeScopeKey?: string } = {},
) {
  return {
    id,
    title: opts.title ?? `title-${id}`,
    summary: opts.summary ?? `summary-${id}`,
    timelineAt: opts.timelineAt ?? '2026-08-19T00:00:00.000Z',
    mergeScopeKey: opts.mergeScopeKey ?? `scope-${id}`,
  };
}

describe('clipDevelopmentBlurb', () => {
  it('truncates to max length without adding ellipsis', () => {
    expect(clipDevelopmentBlurb('abcdefghij', 4)).toBe('abcd');
  });
});

describe('buildEditorEvidencePack', () => {
  it('keeps newest-first catalog without cosine filtering', () => {
    const listed = [
      row('new', { timelineAt: '2026-08-19T00:00:00.000Z' }),
      row('old', { timelineAt: '2026-01-01T00:00:00.000Z' }),
    ];
    const pack = buildEditorEvidencePack({
      listed,
      sameCluster: null,
      catalogCap: 120,
      focusRecent: 20,
      blurbMax: 80,
    });
    expect(pack.catalog.map((c) => c.id)).toEqual(['new', 'old']);
  });

  it('pins same-cluster card to the front when it falls outside the cap', () => {
    const listed = Array.from({ length: 3 }, (_, i) =>
      row(`listed-${i}`, { timelineAt: `2026-08-${10 + i}T00:00:00.000Z` }),
    );
    const same = row('ancient', {
      timelineAt: '2025-01-01T00:00:00.000Z',
      summary: 'old cluster card full text',
    });
    const pack = buildEditorEvidencePack({
      listed,
      sameCluster: same,
      catalogCap: 3,
      focusRecent: 2,
      blurbMax: 80,
    });
    expect(pack.catalog.map((c) => c.id)).toEqual(['ancient', 'listed-0', 'listed-1']);
    expect(pack.focus[0].id).toBe('ancient');
    expect(pack.focus[0].summary).toBe('old cluster card full text');
    expect(pack.catalog[0].blurb).toBe('old cluster card full text');
  });

  it('focuses same-cluster plus the newest catalog cards, not catalog[0] when pinned old', () => {
    const listed = [
      row('d1', { timelineAt: '2026-08-19T00:00:00.000Z', summary: 'newest full' }),
      row('d2', { timelineAt: '2026-08-18T00:00:00.000Z', summary: 'second full' }),
      row('d3', { timelineAt: '2026-08-17T00:00:00.000Z', summary: 'third full' }),
    ];
    const same = row('ancient', { timelineAt: '2025-01-01T00:00:00.000Z', summary: 'ancient full' });
    const pack = buildEditorEvidencePack({
      listed,
      sameCluster: same,
      catalogCap: 4,
      focusRecent: 2,
      blurbMax: 80,
    });
    expect(pack.focus.map((c) => c.id)).toEqual(['ancient', 'd1', 'd2']);
    expect(pack.focus.find((c) => c.id === 'd3')).toBeUndefined();
  });
});
