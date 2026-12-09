import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canonicalizeVote,
  hashVoteLeaf,
  buildVoteMerkleTree,
  getMerkleProof,
  verifyMerkleProof,
} from '../server/merkle.js';

const SAMPLE_VOTES = [
  {
    id: 'vote_1',
    projectId: 'proj_a',
    voterWallet: 'GDQ3Z7X2B5V9K8M1N0P4Q3R2S1T0U9V8W7X6Y5Z4A3B2C1D0E9F8A7B6',
    score: 1,
    signedMessage: 'msg_1',
    signature: 'aa'.repeat(64),
    votedAt: '2026-12-09T10:00:00.000Z',
  },
  {
    id: 'vote_2',
    projectId: 'proj_b',
    voterWallet: 'GBV7K91M0N4P8Q3R2S1T0U9V8W7X6Y5Z4A3B2C1D0E9F8A7B6C5D4E3',
    score: 1,
    signedMessage: 'msg_2',
    signature: 'bb'.repeat(64),
    votedAt: '2026-12-09T10:01:00.000Z',
  },
  {
    id: 'vote_3',
    projectId: 'proj_a',
    voterWallet: 'GA12XY99B5V9K8M1N0P4Q3R2S1T0U9V8W7X6Y5Z4A3B2C1D0E9F8A7B6',
    score: 1,
    signedMessage: 'msg_3',
    signature: 'cc'.repeat(64),
    votedAt: '2026-12-09T10:02:00.000Z',
  },
];

test('buildVoteMerkleTree is deterministic regardless of input ordering', () => {
  const tree1 = buildVoteMerkleTree(SAMPLE_VOTES);
  const tree2 = buildVoteMerkleTree([SAMPLE_VOTES[2], SAMPLE_VOTES[0], SAMPLE_VOTES[1]]);
  assert.equal(tree1.root, tree2.root);
  assert.equal(tree1.root.length, 64);
  assert.equal(tree1.leafCount, 3);
});

test('buildVoteMerkleTree handles empty and single-vote sets deterministically', () => {
  const empty1 = buildVoteMerkleTree([]);
  const empty2 = buildVoteMerkleTree([]);
  assert.equal(empty1.root, empty2.root);
  assert.equal(empty1.leafCount, 0);

  const single = buildVoteMerkleTree([SAMPLE_VOTES[0]]);
  assert.equal(single.leafCount, 1);
  assert.equal(single.root, hashVoteLeaf(SAMPLE_VOTES[0]));
});

test('tampering with any vote field deterministically changes the Merkle root', () => {
  const original = buildVoteMerkleTree(SAMPLE_VOTES);
  const tamperedVotes = SAMPLE_VOTES.map((v, i) =>
    i === 1 ? { ...v, projectId: 'proj_c' } : v
  );
  const tampered = buildVoteMerkleTree(tamperedVotes);
  assert.notEqual(original.root, tampered.root);
});

test('canonicalizeVote produces identical output for camelCase and snake_case rows', () => {
  const snakeRow = {
    id: 'vote_1',
    project_id: 'proj_a',
    voter_wallet: 'GDQ3Z7X2B5V9K8M1N0P4Q3R2S1T0U9V8W7X6Y5Z4A3B2C1D0E9F8A7B6',
    score: 1,
    signed_message: 'msg_1',
    signature: 'aa'.repeat(64),
    voted_at: '2026-12-09T10:00:00.000Z',
  };
  assert.equal(canonicalizeVote(SAMPLE_VOTES[0]), canonicalizeVote(snakeRow));
});

test('Merkle inclusion proofs verify for every leaf and fail on tampering', () => {
  const tree = buildVoteMerkleTree(SAMPLE_VOTES);
  for (const vote of SAMPLE_VOTES) {
    const proof = getMerkleProof(tree, vote.id);
    assert.ok(proof);
    assert.equal(verifyMerkleProof(proof), true);

    // Tampered leaf hash must fail verification
    assert.equal(
      verifyMerkleProof({
        ...proof,
        leafHash: '0'.repeat(64),
      }),
      false
    );
  }
  assert.equal(getMerkleProof(tree, 'nonexistent_vote'), null);
});
