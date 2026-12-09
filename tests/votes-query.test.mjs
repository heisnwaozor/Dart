import test from 'node:test';
import assert from 'node:assert/strict';
import { filterAndPaginateVotes } from '../server/votes-query.js';

const sampleVotes = [
  { id: 'v1', projectId: 'p1', voterWallet: 'GALPHA', timestamp: '2026-04-01T10:00:00Z' },
  { id: 'v2', projectId: 'p2', voterWallet: 'GBETA', timestamp: '2026-04-01T12:00:00Z' },
  { id: 'v3', projectId: 'p1', voterWallet: 'GGAMMA', timestamp: '2026-04-01T14:00:00Z' },
  { id: 'v4', projectId: 'p1', voterWallet: 'GALPHA', timestamp: '2026-04-01T16:00:00Z' }
];

test('filterAndPaginateVotes orders newest first and filters by projectId and voterWallet', () => {
  const byProject = filterAndPaginateVotes(sampleVotes, { projectId: 'p1' });
  assert.equal(byProject.total, 3);
  assert.deepEqual(byProject.votes.map(v => v.id), ['v4', 'v3', 'v1']);

  const byWallet = filterAndPaginateVotes(sampleVotes, { voterWallet: 'galpha' });
  assert.equal(byWallet.total, 2);
  assert.deepEqual(byWallet.votes.map(v => v.id), ['v4', 'v1']);
});

test('filterAndPaginateVotes applies limit and offset pagination cleanly', () => {
  const page1 = filterAndPaginateVotes(sampleVotes, { limit: '2', offset: '0' });
  assert.deepEqual(page1.votes.map(v => v.id), ['v4', 'v3']);
  assert.equal(page1.hasMore, true);

  const page2 = filterAndPaginateVotes(sampleVotes, { limit: '2', offset: '2' });
  assert.deepEqual(page2.votes.map(v => v.id), ['v2', 'v1']);
  assert.equal(page2.hasMore, false);
});
