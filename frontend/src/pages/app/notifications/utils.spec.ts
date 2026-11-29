import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { NotificationItem } from '../../../types/models';
import {
  applyThreadRead,
  groupInboxThreads,
  inboxThreadListItem,
  unreadIdsInThread,
} from './utils';

function item(partial: Partial<NotificationItem> & Pick<NotificationItem, 'id'>): NotificationItem {
  return {
    monitorId: 'm1',
    monitorTitle: 'Monitor',
    alertId: 'a1',
    title: partial.title ?? partial.id,
    body: '',
    feedItemId: null,
    link: '',
    readAt: null,
    createdAt: '2026-09-01T00:00:00.000Z',
    ...partial,
  };
}

describe('inbox thread read state', () => {
  it('keeps the list row unread when only the latest item is marked', () => {
    const latest = item({
      id: 'n-new',
      developmentId: 'dev-1',
      createdAt: '2026-09-01T02:00:00.000Z',
      readAt: '2026-09-01T03:00:00.000Z',
    });
    const older = item({
      id: 'n-old',
      developmentId: 'dev-1',
      createdAt: '2026-09-01T01:00:00.000Z',
      readAt: null,
    });
    const [thread] = groupInboxThreads([latest, older]);
    assert.equal(thread.latest.id, 'n-new');
    assert.equal(inboxThreadListItem(thread).readAt, null);
    assert.deepEqual(unreadIdsInThread(thread), ['n-old']);
  });

  it('marks every unread item in the thread so the row becomes read immediately', () => {
    const latest = item({
      id: 'n-new',
      developmentId: 'dev-1',
      createdAt: '2026-09-01T02:00:00.000Z',
    });
    const older = item({
      id: 'n-old',
      developmentId: 'dev-1',
      createdAt: '2026-09-01T01:00:00.000Z',
    });
    const items = [latest, older];
    const [thread] = groupInboxThreads(items);
    assert.deepEqual(unreadIdsInThread(thread).sort(), ['n-new', 'n-old']);

    const { items: next, markedIds } = applyThreadRead(items, thread, '2026-09-01T04:00:00.000Z');
    assert.deepEqual(markedIds.sort(), ['n-new', 'n-old']);
    const [updated] = groupInboxThreads(next);
    assert.equal(inboxThreadListItem(updated).readAt, '2026-09-01T04:00:00.000Z');
    assert.deepEqual(unreadIdsInThread(updated), []);
  });
});
