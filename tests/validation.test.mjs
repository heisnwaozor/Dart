import test from 'node:test';
import assert from 'node:assert/strict';
import {
  validateProjectPayload,
  validateVotePayload,
  isValidHttpsUrl,
  isValidStellarAddress,
  containsXssPayload,
  MAX_BODY_BYTES
} from '../server/validation.js';

const VALID_WALLET = 'GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA';

test('URL allowlist rejects http:// and javascript: protocols and accepts https://', () => {
  assert.equal(isValidHttpsUrl('https://github.com/heisnwaozor/Dart'), true);
  assert.equal(isValidHttpsUrl('http://insecure.example.com'), false);
  assert.equal(isValidHttpsUrl('javascript:alert(1)'), false);
  assert.equal(isValidStellarAddress(VALID_WALLET), true);
  assert.equal(isValidStellarAddress('BAD_WALLET'), false);
  assert.equal(containsXssPayload('<script>alert(1)</script>'), true);
  assert.equal(MAX_BODY_BYTES, 65536);
});

test('validateProjectPayload rejects XSS payloads, non-HTTPS URLs, invalid wallets, and unknown fields', () => {
  const res = validateProjectPayload({
    name: '<script>alert(1)</script>',
    tagline: 'Valid tagline',
    description: 'Valid description',
    submittedBy: 'NOT_A_STELLAR_WALLET',
    repoUrl: 'javascript:alert(1)',
    extraSneakyField: true
  });
  assert.equal(res.valid, false);
  assert.ok(res.errors.length >= 4);
  assert.ok(res.errors.some((e) => e.includes('Unknown field')));
  assert.ok(res.errors.some((e) => e.includes('https://')));
  assert.ok(res.errors.some((e) => e.includes('disallowed HTML/script')));
});

test('validateVotePayload rejects invalid wallet, unknown fields, and short signature', () => {
  const res = validateVotePayload({
    projectId: 'proj_solaris',
    voterWallet: 'INVALID',
    signature: 'short',
    unexpectedKey: 'boom'
  });
  assert.equal(res.valid, false);
  assert.ok(res.errors.some((d) => d.includes('Unknown field')));
  assert.ok(res.errors.some((d) => d.includes('Stellar G-address')));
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
