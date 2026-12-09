import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { handleApiRequest } from '../server/api.js';
import { validateProjectPayload, validateVotePayload, isValidHttpsUrl, isValidStellarAddress } from '../server/validation.js';

const VALID_WALLET = 'GDQ3Z7X2B5V9K8M1N2P4Q3R2S3T2U3V4W7X6Y5Z4A3B2C3D2E3F4A7B6';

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

test('URL allowlist rejects http:// and javascript: protocols and accepts https://', () => {
  assert.equal(isValidHttpsUrl('https://github.com/heisnwaozor/Dart'), true);
  assert.equal(isValidHttpsUrl('http://insecure.example.com'), false);
  assert.equal(isValidHttpsUrl('javascript:alert(1)'), false);
  assert.equal(isValidStellarAddress(VALID_WALLET), true);
  assert.equal(isValidStellarAddress('BAD_WALLET'), false);
});

test('POST /api/projects rejects XSS payloads, non-HTTPS URLs, and unknown fields with 400', async () => {
  const { server, baseUrl } = await startTestServer();
  try {
    const res = await fetch(`${baseUrl}/api/projects`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: '<script>alert(1)</script>',
        tagline: 'Valid tagline',
        description: 'Valid description',
        submittedBy: 'NOT_A_STELLAR_WALLET',
        repoUrl: 'javascript:alert(1)',
        extraSneakyField: true
      })
    });
    assert.equal(res.status, 400);
    const body = await res.json();
    assert.equal(body.ok, false);
    assert.ok(Array.isArray(body.details) && body.details.length >= 3);
  } finally {
    server.close();
  }
});

test('POST /api/votes rejects invalid wallet, unknown fields, and short signature with 400', async () => {
  const { server, baseUrl } = await startTestServer();
  try {
    const res = await fetch(`${baseUrl}/api/votes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        projectId: 'proj_solaris',
        voterWallet: 'INVALID',
        signature: 'short',
        unexpectedKey: 'boom'
      })
    });
    assert.equal(res.status, 400);
    const body = await res.json();
    assert.equal(body.ok, false);
    assert.ok(body.details.some((d) => d.includes('Unknown field')));
  } finally {
    server.close();
  }
});

test('validateProjectPayload and validateVotePayload accept valid sanitized payloads', () => {
  const pRes = validateProjectPayload({
    name: '  Clean Project  ',
    tagline: 'Fast Stellar tooling',
    description: 'Builds audited Soroban utilities',
    submittedBy: VALID_WALLET,
    repoUrl: 'https://github.com/example/repo',
    demoUrl: 'https://demo.example.com',
    coverImage: 'https://cdn.example.com/cover.png'
  });
  assert.equal(pRes.valid, true);
  assert.equal(pRes.data.name, 'Clean Project');

  const vRes = validateVotePayload({
    projectId: 'proj_solaris',
    voterWallet: VALID_WALLET,
    signature: 'a'.repeat(64),
    signedMessage: 'Vote for proj_solaris'
  });
  assert.equal(vRes.valid, true);
});
