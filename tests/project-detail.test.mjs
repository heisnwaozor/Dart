import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveProjectDetail } from '../server/project-detail.js';

test('resolveProjectDetail aggregates live votes for existing project', () => {
  const proj = { id: 'p-stellar', name: 'StellarPay', publicVotesCount: 0 };
  const votes = [
    { id: 'v1', projectId: 'p-stellar', score: 1 },
    { id: 'v2', projectId: 'p-stellar', score: 2 },
    { id: 'v3', projectId: 'other', score: 1 }
  ];
  const res = resolveProjectDetail('p-stellar', (id) => (id === 'p-stellar' ? proj : null), () => votes);
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.ok, true);
  assert.equal(res.body.project.publicVotesCount, 3);
  assert.equal(res.body.project.public_votes_count, 3);
});

test('resolveProjectDetail returns 404 JSON for unknown or empty IDs', () => {
  const missing = resolveProjectDetail('does-not-exist', () => null, () => []);
  assert.equal(missing.statusCode, 404);
  assert.equal(missing.body.ok, false);
  assert.match(missing.body.error, /not found/i);

  const empty = resolveProjectDetail('', () => null, () => []);
  assert.equal(empty.statusCode, 404);
  assert.equal(empty.body.ok, false);
});
