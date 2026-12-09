import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { handleApiRequest } from '../server/api.js';
import { verifyVoteProofEnvelope } from '../server/audit-detail.js';

function startTestServer() {
  const server = http.createServer(async (req, res) => {
    const handled = await handleApiRequest(req, res);
    if (!handled) {
      res.statusCode = 404;
      res.end(JSON.stringify({ ok: false, error: 'Not Found' }));
    }
  });
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      resolve({ server, baseUrl: `http://127.0.0.1:${port}` });
    });
  });
}

test('GET /api/audit/:voteId returns full vote envelope and computed verification status', async () => {
  const { server, baseUrl } = await startTestServer();
  try {
    const res = await fetch(`${baseUrl}/api/audit/vote_1`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.ok, true);
    assert.equal(body.proof.id, 'vote_1');
    assert.equal(body.proof.projectId, 'proj_solaris');
    assert.ok(body.proof.signedMessage.includes('proj_solaris'));
    assert.ok(body.proof.signature.length >= 64);
    assert.equal(typeof body.proof.verified, 'boolean');
    assert.ok(body.proof.verification && typeof body.proof.verification.checks === 'object');
  } finally {
    server.close();
  }
});

test('GET /api/audit/:voteId returns 404 for nonexistent voteId', async () => {
  const { server, baseUrl } = await startTestServer();
  try {
    const res = await fetch(`${baseUrl}/api/audit/vote_does_not_exist`);
    assert.equal(res.status, 404);
    const body = await res.json();
    assert.equal(body.ok, false);
  } finally {
    server.close();
  }
});

test('verifyVoteProofEnvelope detects valid vs tampered SEP-53 vote envelopes', () => {
  const valid = verifyVoteProofEnvelope({
    projectId: 'proj_solaris',
    voterWallet: 'GDQ3Z7X2B5V9K8M1N2P4Q3R2S3T2U3V4W7X6Y5Z4A3B2C3D2E3F4A7B6',
    signedMessage: 'Stellar Signed Message: projectId: "proj_solaris"',
    signature: 'a'.repeat(64),
    scheme: 'sep53'
  });
  assert.equal(valid.verified, true);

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
