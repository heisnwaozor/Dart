import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  buildCanonicalSep53VoteMessage,
  validateSep53VoteMessage,
} from '../server/sep53Spec.js';

const VALID_WALLET = 'GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5';

test('docs/sep53-voting-spec.md exists and documents prefix, ordering, and examples', () => {
  const doc = fs.readFileSync(path.join(process.cwd(), 'docs', 'sep53-voting-spec.md'), 'utf8');
  assert.ok(doc.includes('Stellar Signed Message:\\n'));
  assert.ok(doc.includes('Valid Example Payload'));
  assert.ok(doc.includes('Invalid Example Payloads'));
});

test('validateSep53VoteMessage accepts canonical message built by buildCanonicalSep53VoteMessage', () => {
  const now = 1_765_238_400_000;
  const msg = buildCanonicalSep53VoteMessage({
    hackathonName: 'LATAM Builders Summit 2026',
    projectId: 'proj_solaris',
    projectName: 'Solaris MicroGrid',
    voterWallet: VALID_WALLET,
    timestamp: now,
    nonce: 'dart_nonce_9f8a7b6c5d4e',
  });
  const res = validateSep53VoteMessage(msg, { expectedVoterWallet: VALID_WALLET, now });
  assert.equal(res.valid, true);
  assert.equal(res.parsed.voterWallet, VALID_WALLET);
});

test('validateSep53VoteMessage rejects CRLF, expired timestamp, and voter mismatch', () => {
  const now = 1_765_238_400_000;
  const msg = buildCanonicalSep53VoteMessage({
    hackathonName: 'LATAM Builders Summit 2026',
    projectId: 'proj_solaris',
    projectName: 'Solaris MicroGrid',
    voterWallet: VALID_WALLET,
    timestamp: now - 600_000,
    nonce: 'short',
  }).replace(/\n/g, '\r\n');

  const res = validateSep53VoteMessage(msg, {
    expectedVoterWallet: 'GCK4LPO7V7K2M3N4P5Q6R2S3T4U5V6W7X2Y3Z4A5B6C7D2E3F4A5B6C7',
    now,
  });
  assert.equal(res.valid, false);
  assert.ok(res.errors.length >= 3);
});
