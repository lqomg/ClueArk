import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  developmentActivityAtMs,
  developmentHasSubstantiveUpdate,
  sortTopicDevelopments,
} from './topicTimeline.util.ts';

function row(partial: {
  id: string;
  occurredAt: string;
  timelineAt?: string;
  lastMeaningfulAt?: string | null;
}) {
  return {
    id: partial.id,
    occurredAt: partial.occurredAt,
    timelineAt: partial.timelineAt ?? partial.occurredAt,
    lastMeaningfulAt: partial.lastMeaningfulAt ?? null,
  } as Parameters<typeof sortTopicDevelopments>[0][number];
}

describe('topicTimeline.util', () => {
  it('sorts by lastMeaningfulAt so substantive upserts float to top', () => {
    const earlyStoryLateUpdate = row({
      id: 'a',
      occurredAt: '2026-11-11T22:15:39.000Z',
      lastMeaningfulAt: '2026-11-12T22:00:15.000Z',
    });
    const midStory = row({
      id: 'b',
      occurredAt: '2026-11-12T12:39:57.000Z',
      lastMeaningfulAt: '2026-11-12T13:50:41.000Z',
    });
    const fresh = row({
      id: 'c',
      occurredAt: '2026-11-12T23:56:58.000Z',
      lastMeaningfulAt: '2026-11-12T23:56:58.000Z',
    });
    assert.deepEqual(
      sortTopicDevelopments([earlyStoryLateUpdate, midStory, fresh]).map((d) => d.id),
      ['c', 'a', 'b'],
    );
  });

  it('activity at prefers the later of primary and lastMeaningfulAt', () => {
    const item = row({
      id: 'a',
      occurredAt: '2026-11-11T22:15:39.000Z',
      lastMeaningfulAt: '2026-11-12T22:00:15.000Z',
    });
    assert.equal(developmentActivityAtMs(item), Date.parse('2026-11-12T22:00:15.000Z'));
  });

  it('flags substantive update only when activity is clearly later', () => {
    assert.equal(
      developmentHasSubstantiveUpdate(
        row({
          id: 'a',
          occurredAt: '2026-11-11T22:15:39.000Z',
          lastMeaningfulAt: '2026-11-12T22:00:15.000Z',
        }),
      ),
      true,
    );
    assert.equal(
      developmentHasSubstantiveUpdate(
        row({
          id: 'b',
          occurredAt: '2026-11-12T23:56:58.000Z',
          lastMeaningfulAt: '2026-11-12T23:56:58.000Z',
        }),
      ),
      false,
    );
  });
});
