import test from 'node:test';
import assert from 'node:assert/strict';
import { queryAuditLedger, toAuditProofRecord } from '../server/audit-ledger.js';

const SAMPLE_VOTES = [
  {
    id: 'vote_1',
    projectId: 'proj_solaris',
    projectName: 'Solaris MicroGrid',
    voterWallet: 'GDQ3Z7X2B5V9K8M1N2P4Q3R2S3T2U3V4W7X6Y5Z4A3B2C3D2E3F4A7B6',
    voterName: 'Mateo Silva',
    voterAvatar: null,
    voterProvider: 'google',
    score: 1,
    signedMessage: 'Stellar Signed Message: projectId: "proj_solaris"',
    signature: '7e8f1a2b3c4d5e6f7a8b9c0d1e2f3a4b5c6d7e8f9a0b1c2d3e4f5a6b7c8d9e0f',
    scheme: 'sep53',
    txHash: 'stellar:tx:c1a2e3f4b5d67890',
    votedAt: '2026-11-14T16:20:00Z'
  },
  {
    id: 'vote_2',
    projectId: 'proj_agenticvault',
    projectName: 'AgenticVault AI',
    voterWallet: 'GBV7K91M0N4P8Q3R2S1T0U9V8W7X6Y5Z4A3B2C1D0E9F8A7B6C5D4E3',
    voterName: 'Camila Torres',
    voterAvatar: null,
    voterProvider: 'github',
    score: 1,
    signedMessage: 'Stellar Signed Message: projectId: "proj_agenticvault"',
    signature: 'a9b8c7d6e5f4a3b2c1d0e9f8a7b6c5d4e3f2a1b0c9d8e7f6a5b4c3d2e1f0a9b8',
    scheme: 'sep53',
    txHash: 'stellar:tx:89ab7cd6e51234',
    votedAt: '2026-11-14T17:05:00Z'
  },
  {
    id: 'vote_3',
    projectId: 'proj_superswap',
    projectName: 'SuperSwap Soroban',
    voterWallet: 'GA12XY99B5V9K8M1N0P4Q3R2S1T0U9V8W7X6Y5Z4A3B2C1D0E9F8A7B6',
    voterName: 'Lucas Fernandez',
    voterAvatar: null,
    voterProvider: 'email',
    score: 1,
    signedMessage: 'Stellar Signed Message: projectId: "proj_superswap"',
    signature: '4b5c6d7e8f9a0b1c2d3e4f5a6b7c8d9e0f1a2b3c4d5e6f7a8b9c0d1e2f3a4b5c',
    scheme: 'sep53',
    txHash: 'stellar:tx:4567ef89ab5678',
    votedAt: '2026-11-14T18:40:00Z'
  }
];

test('queryAuditLedger returns chronological vote proofs with payload, signature, scheme, and txHash', () => {
  const proofs = queryAuditLedger(SAMPLE_VOTES);
  assert.equal(proofs.length, 3);
  assert.equal(proofs[0].id, 'vote_3');
  assert.equal(proofs[2].id, 'vote_1');
  for (const proof of proofs) {
    assert.ok(proof.signedMessage);
    assert.ok(proof.signature);
    assert.equal(proof.scheme, 'sep53');
    assert.ok(proof.txHash);
    assert.ok(proof.voter.wallet);
  }
});

test('queryAuditLedger filters by project, voter, signature snippet, and supports asc order', () => {
  const byProject = queryAuditLedger(SAMPLE_VOTES, { project: 'proj_solaris' });
  assert.equal(byProject.length, 1);
  assert.equal(byProject[0].id, 'vote_1');

  const byVoter = queryAuditLedger(SAMPLE_VOTES, { voter: 'Camila' });
  assert.equal(byVoter.length, 1);
  assert.equal(byVoter[0].voter.name, 'Camila Torres');

  const bySig = queryAuditLedger(SAMPLE_VOTES, { signature: '4567ef89ab' });
  assert.equal(bySig.length, 1);
  assert.equal(bySig[0].projectId, 'proj_superswap');

  const asc = queryAuditLedger(SAMPLE_VOTES, { order: 'asc' });
  assert.equal(asc[0].id, 'vote_1');
  assert.equal(asc[2].id, 'vote_3');
  assert.equal(toAuditProofRecord(SAMPLE_VOTES[0]).voter.name, 'Mateo Silva');
});
