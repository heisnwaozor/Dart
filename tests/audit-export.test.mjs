import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AUDIT_EXPORT_SCHEMA_VERSION,
  buildVerifiedVotesExport,
  computeVotesMerkleRoot,
  handleAuditExportRequest,
} from '../server/auditExport.js';

function createMockResponse() {
  const headers = {};
  let body = '';
  return {
    statusCode: 200,
    setHeader(k, v) { headers[k.toLowerCase()] = String(v); },
    getHeader(k) { return headers[k.toLowerCase()]; },
    end(chunk = '') { body += chunk; },
    get headers() { return headers; },
    get body() { return body; },
  };
}

test('computeVotesMerkleRoot is deterministic regardless of input order', () => {
  const v1 = { id: 'v1', projectId: 'p1', voterWallet: 'GAAA', score: 1, signature: 'sig1', txHash: 'tx1', votedAt: '2026-12-01T00:00:00Z' };
  const v2 = { id: 'v2', projectId: 'p2', voterWallet: 'GBBB', score: 1, signature: 'sig2', txHash: 'tx2', votedAt: '2026-12-02T00:00:00Z' };
  assert.equal(computeVotesMerkleRoot([v1, v2]), computeVotesMerkleRoot([v2, v1]));
  assert.match(computeVotesMerkleRoot([v1, v2]), /^[a-f0-9]{64}$/);
});

test('computeVotesMerkleRoot changes when vote payload mutates', () => {
  const v1 = { id: 'v1', projectId: 'p1', voterWallet: 'GAAA', score: 1, signature: 'sig1', txHash: 'tx1', votedAt: '2026-12-01T00:00:00Z' };
  const v1Tampered = { ...v1, signature: 'sig_tampered' };
  assert.notEqual(computeVotesMerkleRoot([v1]), computeVotesMerkleRoot([v1Tampered]));
});

test('computeVotesMerkleRoot handles empty vote set cleanly', () => {
  const root = computeVotesMerkleRoot([]);
  assert.match(root, /^[a-f0-9]{64}$/);
});

test('buildVerifiedVotesExport includes schemaVersion, merkle metadata, and leaves', () => {
  const exp = buildVerifiedVotesExport([
    { id: 'v1', projectId: 'p1', projectName: 'Alpha', voterWallet: 'GAAA', voterName: 'Alice', score: 1, signature: 's1', txHash: 't1', votedAt: '2026-12-01T00:00:00Z' },
  ], '2026-12-09T18:00:00.000Z');
  assert.equal(exp.schemaVersion, AUDIT_EXPORT_SCHEMA_VERSION);
  assert.equal(exp.totalVotes, 1);
  assert.equal(exp.merkle.leafCount, 1);
  assert.equal(exp.leaves.length, 1);
  assert.equal(exp.votes[0].projectId, 'p1');
});

test('handleAuditExportRequest emits Content-Disposition, schema version, and Merkle root headers', () => {
  const res = createMockResponse();
  const sampleVotes = [
    { id: 'v1', project_id: 'p1', project_name: 'Alpha', voter_wallet: 'GAAA', voter_name: 'Alice', voter_provider: 'google', score: 1, signed_message: 'msg1', signature: 'sig1', scheme: 'sep53', tx_hash: 'tx1', voted_at: '2026-12-01T00:00:00Z' },
  ];
  const payload = handleAuditExportRequest(res, () => sampleVotes);
  assert.equal(res.statusCode, 200);
  assert.match(res.headers['content-disposition'], /^attachment; filename="dart-verified-votes-\d{4}-\d{2}-\d{2}\.json"$/);
  assert.equal(res.headers['x-audit-schema-version'], AUDIT_EXPORT_SCHEMA_VERSION);
  assert.equal(res.headers['x-merkle-root'], payload.merkle.root);
  const parsed = JSON.parse(res.body);
  assert.equal(parsed.totalVotes, 1);
  assert.equal(parsed.merkle.root, res.headers['x-merkle-root']);
});
