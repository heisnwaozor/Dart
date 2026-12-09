import test from 'node:test';
import assert from 'node:assert/strict';
import { getAuditVoteDetail, verifyVoteProofEnvelope } from '../server/audit-detail.js';

const VOTES = [
  {
    id: 'vote_1',
    projectId: 'proj_solaris',
    projectName: 'Solaris MicroGrid',
    voterWallet: 'GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
    voterName: 'Mateo Silva',
    voterAvatar: null,
    voterProvider: 'google',
    score: 1,
    signedMessage: 'Stellar Signed Message: projectId: "proj_solaris"',
    signature: '7e8f1a2b3c4d5e6f7a8b9c0d1e2f3a4b5c6d7e8f9a0b1c2d3e4f5a6b7c8d9e0f',
    scheme: 'sep53',
    txHash: 'stellar:tx:c1a2e3f4b5d67890',
    votedAt: '2026-11-14T16:20:00Z'
  }
];

test('getAuditVoteDetail returns full vote envelope and computed verification status', () => {
  const proof = getAuditVoteDetail(VOTES, 'vote_1');
  assert.ok(proof);
  assert.equal(proof.id, 'vote_1');
  assert.equal(proof.projectId, 'proj_solaris');
  assert.equal(proof.verified, true);
  assert.equal(proof.verification.checks.bindsProjectId, true);
});

test('getAuditVoteDetail returns null for nonexistent voteId (mapped to HTTP 404)', () => {
  assert.equal(getAuditVoteDetail(VOTES, 'vote_does_not_exist'), null);
});

test('verifyVoteProofEnvelope detects tampered SEP-53 vote envelopes', () => {
  const tampered = verifyVoteProofEnvelope({
    projectId: 'proj_other',
    voterWallet: 'INVALID_WALLET',
    signedMessage: 'Stellar Signed Message: projectId: "proj_solaris"',
    signature: 'short',
    scheme: 'sep53'
  });
  assert.equal(tampered.verified, false);
  assert.equal(tampered.checks.bindsProjectId, false);
  assert.equal(tampered.checks.validWalletFormat, false);
});
