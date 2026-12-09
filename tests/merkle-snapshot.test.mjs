import test from 'node:test';
import assert from 'node:assert/strict';
import { computeMerkleRoot, createMerkleSnapshot, verifyMerkleSnapshot } from '../server/merkle.js';

test('computeMerkleRoot is deterministic regardless of input vote order', () => {
  const v1 = { id: '1', projectId: 'p1', voterWallet: 'GAAA', signature: 'sig1', votedAt: '2026-12-01T00:00:00Z' };
  const v2 = { id: '2', projectId: 'p2', voterWallet: 'GBBB', signature: 'sig2', votedAt: '2026-12-01T00:01:00Z' };
  const r1 = computeMerkleRoot([v1, v2]);
  const r2 = computeMerkleRoot([v2, v1]);
  assert.equal(r1, r2);
  assert.equal(r1.length, 64);
});

test('createMerkleSnapshot and verifyMerkleSnapshot validate integrity and detect tampering', () => {
  const votes = [
    { id: '1', projectId: 'p1', voterWallet: 'GAAA', signature: 'sig1', votedAt: '2026-12-01T00:00:00Z' },
  ];
  const snap = createMerkleSnapshot(votes, '2026-12-09T00:00:00.000Z');
  assert.equal(snap.date, '2026-12-09');
  assert.equal(snap.voteCount, 1);
  assert.equal(verifyMerkleSnapshot(snap, votes).valid, true);

  const tampered = [{ ...votes[0], projectId: 'p999' }];
  assert.equal(verifyMerkleSnapshot(snap, tampered).valid, false);
});
