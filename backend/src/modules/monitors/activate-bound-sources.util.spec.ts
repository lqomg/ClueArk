import { MONITOR_SOURCE_ROLE } from './monitor-source-role';
import {
  ACTIVATE_BOUND_SOURCES_MAX,
  buildActivateSourceBindings,
  normalizeActivateBoundSourcesMode,
  resolveActivateSourceIds,
} from './activate-bound-sources.util';

describe('activate-bound-sources.util', () => {
  describe('normalizeActivateBoundSourcesMode', () => {
    it('defaults to merge', () => {
      expect(normalizeActivateBoundSourcesMode(undefined)).toBe('merge');
      expect(normalizeActivateBoundSourcesMode('merge')).toBe('merge');
      expect(normalizeActivateBoundSourcesMode('nope')).toBe('merge');
    });

    it('accepts replace', () => {
      expect(normalizeActivateBoundSourcesMode('replace')).toBe('replace');
    });
  });

  describe('resolveActivateSourceIds', () => {
    it('replace uses incoming only', () => {
      const r = resolveActivateSourceIds({
        mode: 'replace',
        previousIds: ['a', 'b'],
        incomingIds: ['c'],
      });
      expect(r).toEqual({ ok: true, nextIds: ['c'], addedIds: ['c'] });
    });

    it('merge unions without dropping previous', () => {
      const r = resolveActivateSourceIds({
        mode: 'merge',
        previousIds: ['a', 'b'],
        incomingIds: ['c', 'a'],
      });
      expect(r).toEqual({ ok: true, nextIds: ['a', 'b', 'c'], addedIds: ['c'] });
    });

    it('rejects when over max', () => {
      const previousIds = Array.from({ length: ACTIVATE_BOUND_SOURCES_MAX }, (_, i) => `p${i}`);
      const r = resolveActivateSourceIds({
        mode: 'merge',
        previousIds,
        incomingIds: ['extra'],
      });
      expect(r).toEqual({ ok: false, error: 'too_many_sources' });
    });
  });

  describe('buildActivateSourceBindings', () => {
    it('returns null when no primary ids', () => {
      expect(
        buildActivateSourceBindings({
          nextIds: ['a'],
          previousBindings: [],
          primaryIds: [],
        }),
      ).toBeNull();
    });

    it('upgrades primary and preserves prior roles for others', () => {
      const bindings = buildActivateSourceBindings({
        nextIds: ['a', 'b', 'c'],
        previousBindings: [
          {
            sourceId: 'a',
            role: MONITOR_SOURCE_ROLE.Reference,
            feedStrictness: 'filtered',
          },
          {
            sourceId: 'b',
            role: MONITOR_SOURCE_ROLE.PrimarySubjectFeed,
            feedStrictness: 'all',
          },
        ],
        primaryIds: ['a', 'c'],
      });
      expect(bindings).toEqual([
        {
          sourceId: 'a',
          role: MONITOR_SOURCE_ROLE.PrimarySubjectFeed,
          feedStrictness: 'filtered',
        },
        {
          sourceId: 'b',
          role: MONITOR_SOURCE_ROLE.PrimarySubjectFeed,
          feedStrictness: 'all',
        },
        {
          sourceId: 'c',
          role: MONITOR_SOURCE_ROLE.PrimarySubjectFeed,
          feedStrictness: 'filtered',
        },
      ]);
    });
  });
});
