import test from 'node:test';
import assert from 'node:assert/strict';
import { buildLeaderboard } from '../server/leaderboard.js';

test('buildLeaderboard aggregates votes, breaks ties deterministically, and computes share percentages', () => {
  const projects = [
    { id: 'proj-b', name: 'Beta', submittedAt: '2026-04-02T10:00:00Z', publicVotesCount: 0 },
    { id: 'proj-a', name: 'Alpha', submittedAt: '2026-04-01T10:00:00Z', publicVotesCount: 0 },
    { id: 'proj-c', name: 'Gamma', submittedAt: '2026-04-03T10:00:00Z', publicVotesCount: 0 }
  ];
  const votes = [
    { projectId: 'proj-c', score: 1 },
    { projectId: 'proj-c', score: 1 },
    { projectId: 'proj-b', score: 1 },
    { projectId: 'proj-a', score: 1 }
  ];

  const { totalVotes, leaderboard } = buildLeaderboard(projects, votes);
  assert.equal(totalVotes, 4);
  assert.deepEqual(leaderboard.map(p => p.id), ['proj-c', 'proj-a', 'proj-b']);
  assert.deepEqual(leaderboard.map(p => p.rank), [1, 2, 3]);
  assert.deepEqual(leaderboard.map(p => p.voteSharePercent), [50, 25, 25]);
});

test('buildLeaderboard handles zero votes gracefully', () => {
  const projects = [
    { id: 'proj-2', name: 'Two', submittedAt: '2026-04-02T00:00:00Z', publicVotesCount: 0 },
    { id: 'proj-1', name: 'One', submittedAt: '2026-04-01T00:00:00Z', publicVotesCount: 0 }
  ];
  const { totalVotes, leaderboard } = buildLeaderboard(projects, []);
  assert.equal(totalVotes, 0);
  assert.deepEqual(leaderboard.map(p => p.id), ['proj-1', 'proj-2']);
  assert.deepEqual(leaderboard.map(p => p.voteSharePercent), [0, 0]);
});
