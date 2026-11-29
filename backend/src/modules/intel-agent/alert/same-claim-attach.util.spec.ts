import { findSameClaimAttachTarget } from './same-claim-attach.util';

describe('findSameClaimAttachTarget', () => {
  const nearMs = Date.parse('2026-11-20T12:00:00.000Z');
  const farMs = Date.parse('2026-09-20T12:00:00.000Z');

  const catalog = [
    {
      id: 'dev-restore',
      title: 'NVIDIA Board Unanimously Restores Jensen Huang as President, CEO, and Director',
      summary: 'Board voted to reinstate Huang.',
      timelineAtMs: nearMs,
    },
    {
      id: 'dev-hearing',
      title: 'Huang Faces Dec. 3 Senate Hearing on Export Controls',
      summary: 'Senate Banking set a public hearing.',
      timelineAtMs: nearMs,
    },
  ];

  const opts = {
    minSharedTokens: 3,
    minTitleJaccard: 0.45,
    minCoverage: 0.5,
    excludeTerms: ['NVIDIA', 'Huang', 'Jensen'],
    windowHours: 72,
    probeAtMs: nearMs,
  };

  it('matches near-duplicate reinstatement claim within window', () => {
    const hit = findSameClaimAttachTarget(
      'NVIDIA Board Restores Huang to CEO Role After Two-Week Dismissal',
      catalog,
      opts,
    );
    expect(hit?.id).toBe('dev-restore');
    expect(hit && hit.shared).toBeGreaterThanOrEqual(3);
  });

  it('does not force-attach unrelated claim', () => {
    const hit = findSameClaimAttachTarget(
      'US Commerce Adds Megaspeed Affiliates to Entity List',
      catalog,
      opts,
    );
    expect(hit).toBeNull();
  });

  it('skips template title match outside time window (FOMC-style)', () => {
    const hit = findSameClaimAttachTarget(
      'Warsh press conference: opening statement, Q&A and full video released',
      [
        {
          id: 'dev-sep',
          title: 'Warsh September press conference: statement, Q&A and video published',
          timelineAtMs: farMs,
        },
      ],
      {
        minSharedTokens: 3,
        minTitleJaccard: 0.45,
        minCoverage: 0.5,
        excludeTerms: ['Kevin Warsh', 'FOMC', 'Federal Reserve'],
        windowHours: 72,
        probeAtMs: nearMs,
      },
    );
    expect(hit).toBeNull();
  });

  it('matches same template title when both stamps are within window', () => {
    const hit = findSameClaimAttachTarget(
      'Warsh press conference: opening statement, Q&A and full video released',
      [
        {
          id: 'dev-same-day',
          title: 'Warsh press conference: statement, Q&A and video published',
          timelineAtMs: nearMs + 6 * 3600_000,
        },
      ],
      {
        minSharedTokens: 3,
        minTitleJaccard: 0.45,
        minCoverage: 0.5,
        excludeTerms: ['Kevin Warsh', 'FOMC', 'Federal Reserve'],
        windowHours: 72,
        probeAtMs: nearMs,
      },
    );
    expect(hit?.id).toBe('dev-same-day');
  });

  it('returns null when window is on but probe time is missing', () => {
    const hit = findSameClaimAttachTarget(
      'NVIDIA Board Restores Huang to CEO Role After Two-Week Dismissal',
      catalog,
      { ...opts, probeAtMs: NaN },
    );
    expect(hit).toBeNull();
  });

  it('returns null for empty inputs', () => {
    expect(findSameClaimAttachTarget('', catalog, opts)).toBeNull();
    expect(findSameClaimAttachTarget('Board Restores Huang', [], opts)).toBeNull();
  });
});
