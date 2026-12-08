import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AUDIT_EXPORT_SCHEMA_VERSION,
  computeVotesMerkleRoot,
  buildAuditExportPayload,
  sendAuditExportResponse
} from '../server/auditExport.js';

const SAMPLE_VOTES = [
  {
    id: 'vote_2',
    projectId: 'proj_agenticvault',
    projectName: 'AgenticVault AI',
    voterWallet: 'GBV7K91M0N4P8Q3R2S1T0U9V8W7X6Y5Z4A3B2C1D0E9F8A7B6C5D4E3',
    voterName: 'Camila Torres',
    voterProvider: 'github',
    score: 1,
    signedMessage: 'Stellar Signed Message: HackathonVote\nprojectId: "proj_agenticvault"',
    signature: 'a9b8c7d6e5f4a3b2c1d0e9f8a7b6c5d4e3f2a1b0c9d8e7f6a5b4c3d2e1f0a9b8',
    scheme: 'sep53',
    txHash: 'stellar:tx:89ab7cd6e5...1234',
    votedAt: '2026-11-14T17:05:00Z'
  },
  {
    id: 'vote_1',
    projectId: 'proj_solaris',
    projectName: 'Solaris MicroGrid',
    voterWallet: 'GDQ3Z7X2B5V9K8M1N0P4Q3R2S1T0U9V8W7X6Y5Z4A3B2C1D0E9F8A7B6',
    voterName: 'Mateo Silva',
    voterProvider: 'google',
    score: 1,
    signedMessage: 'Stellar Signed Message: HackathonVote\nprojectId: "proj_solaris"',
    signature: '7e8f1a2b3c4d5e6f7a8b9c0d1e2f3a4b5c6d7e8f9a0b1c2d3e4f5a6b7c8d9e0f',
    scheme: 'sep53',
    txHash: 'stellar:tx:c1a2e3f4b5d6...7890',
    votedAt: '2026-11-14T16:20:00Z'
  }
];

test('computeVotesMerkleRoot is deterministic regardless of input ordering', () => {
  const rootA = computeVotesMerkleRoot(SAMPLE_VOTES);
  const rootB = computeVotesMerkleRoot([...SAMPLE_VOTES].reverse());
  assert.match(rootA, /^0x[0-9a-f]{64}$/);
  assert.equal(rootA, rootB);
});

test('computeVotesMerkleRoot changes when any vote signature is altered', () => {
  const originalRoot = computeVotesMerkleRoot(SAMPLE_VOTES);
  const tampered = SAMPLE_VOTES.map((v, idx) =>
    idx === 0 ? { ...v, signature: 'f'.repeat(64) } : v
  );
  const tamperedRoot = computeVotesMerkleRoot(tampered);
  assert.notEqual(originalRoot, tamperedRoot);
});

test('computeVotesMerkleRoot handles empty vote sets cleanly', () => {
  const emptyRoot = computeVotesMerkleRoot([]);
  assert.match(emptyRoot, /^0x[0-9a-f]{64}$/);
});

test('buildAuditExportPayload includes schemaVersion, merkleRoot, totalVotes, and canonically sorted votes', () => {
  const payload = buildAuditExportPayload(SAMPLE_VOTES, {
    exportedAt: '2026-12-08T18:00:00.000Z'
  });
  assert.equal(payload.schemaVersion, AUDIT_EXPORT_SCHEMA_VERSION);
  assert.equal(payload.exportedAt, '2026-12-08T18:00:00.000Z');
  assert.equal(payload.totalVotes, 2);
  assert.equal(payload.hashAlgorithm, 'sha256');
  assert.match(payload.merkleRoot, /^0x[0-9a-f]{64}$/);
  assert.equal(payload.votes[0].id, 'vote_1');
  assert.equal(payload.votes[1].id, 'vote_2');
});

test('sendAuditExportResponse sets Content-Disposition attachment headers and streams valid JSON', () => {
  const headers = {};
  let body = '';
  const mockRes = {
    statusCode: 0,
    setHeader(k, v) {
      headers[k.toLowerCase()] = v;
    },
    end(chunk) {
      body += chunk;
    }
  };

  sendAuditExportResponse(mockRes, SAMPLE_VOTES, {
    exportedAt: '2026-12-08T18:00:00.000Z'
  });

  assert.equal(mockRes.statusCode, 200);
  assert.equal(headers['content-type'], 'application/json; charset=utf-8');
  assert.match(
    headers['content-disposition'],
    /^attachment; filename="dart-verified-votes-2026-12-08T18-00-00-000Z\.json"$/
  );
  assert.equal(headers['x-audit-schema-version'], AUDIT_EXPORT_SCHEMA_VERSION);
  assert.match(headers['x-audit-merkle-root'], /^0x[0-9a-f]{64}$/);

  const parsed = JSON.parse(body);
  assert.equal(parsed.totalVotes, 2);
  assert.equal(parsed.merkleRoot, headers['x-audit-merkle-root']);
});
