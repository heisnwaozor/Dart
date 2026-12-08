import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  EMPTY_MERKLE_ROOT,
  computeMerkleRoot,
  createDailyMerkleSnapshot,
  verifyMerkleSnapshot,
  FileMerkleSnapshotStore,
  recordDailySnapshot,
} from '../server/merkle-snapshots.js';

const sampleVotes = [
  {
    id: 'vote-1',
    projectId: 'proj-a',
    voterWallet: 'GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5',
    score: 1,
    signature: 'sig-aaa',
    scheme: 'sep-53',
    txHash: 'tx-111',
    votedAt: '2026-12-08T10:00:00.000Z',
  },
  {
    id: 'vote-2',
    projectId: 'proj-b',
    voterWallet: 'GCEZWKCA5VLDNRLN3RPRJMRZOX3Z6G5CHCGSNFHEYVXM3XOJMDS674JZ',
    score: 1,
    signature: 'sig-bbb',
    scheme: 'sep-53',
    txHash: 'tx-222',
    votedAt: '2026-12-08T10:05:00.000Z',
  },
  {
    id: 'vote-3',
    projectId: 'proj-a',
    voterWallet: 'GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN',
    score: 1,
    signature: 'sig-ccc',
    scheme: 'sep-53',
    txHash: 'tx-333',
    votedAt: '2026-12-08T10:10:00.000Z',
  },
];

test('computeMerkleRoot returns deterministic empty root for empty vote set', () => {
  const res = computeMerkleRoot([]);
  assert.equal(res.merkleRoot, EMPTY_MERKLE_ROOT);
  assert.equal(res.leafCount, 0);
});

test('computeMerkleRoot is deterministic and invariant to vote ordering', () => {
  const forward = computeMerkleRoot(sampleVotes);
  const reversed = computeMerkleRoot([...sampleVotes].reverse());

  assert.equal(forward.leafCount, 3);
  assert.equal(forward.merkleRoot.length, 64);
  assert.equal(forward.merkleRoot, reversed.merkleRoot);
});

test('verifyMerkleSnapshot validates signed daily snapshot and rejects tampered votes', () => {
  const secret = 'test-merkle-hmac-secret';
  const snapshot = createDailyMerkleSnapshot(sampleVotes, {
    now: new Date('2026-12-08T00:00:00.000Z'),
    signingSecret: secret,
  });

  const ok = verifyMerkleSnapshot(snapshot, { votes: sampleVotes, signingSecret: secret });
  assert.equal(ok.valid, true);
  assert.deepEqual(ok.errors, []);

  const tamperedVotes = [
    { ...sampleVotes[0], projectId: 'proj-tampered' },
    sampleVotes[1],
    sampleVotes[2],
  ];
  const bad = verifyMerkleSnapshot(snapshot, { votes: tamperedVotes, signingSecret: secret });
  assert.equal(bad.valid, false);
  assert.ok(bad.errors.some((e) => e.includes('Merkle root mismatch')));
});

test('FileMerkleSnapshotStore persists chained daily checkpoints and skips identical duplicates', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dart-merkle-'));
  const logFile = path.join(tmpDir, 'merkle-snapshots.jsonl');
  const store = new FileMerkleSnapshotStore(logFile);

  const day1 = recordDailySnapshot({
    votes: sampleVotes.slice(0, 2),
    store,
    now: new Date('2026-12-07T00:00:00.000Z'),
  });
  assert.equal(day1.created, true);
  assert.equal(day1.snapshot.previousRoot, null);

  // Repeating identical day-1 snapshot should be idempotent
  const day1Repeat = recordDailySnapshot({
    votes: sampleVotes.slice(0, 2),
    store,
    now: new Date('2026-12-07T12:00:00.000Z'),
  });
  assert.equal(day1Repeat.created, false);
  assert.equal(store.list().length, 1);

  // Day-2 snapshot chains previousRoot to day-1 merkleRoot
  const day2 = recordDailySnapshot({
    votes: sampleVotes,
    store,
    now: new Date('2026-12-08T00:00:00.000Z'),
  });
  assert.equal(day2.created, true);
  assert.equal(day2.snapshot.previousRoot, day1.snapshot.merkleRoot);
  assert.equal(store.list().length, 2);

  fs.rmSync(tmpDir, { recursive: true, force: true });
});
