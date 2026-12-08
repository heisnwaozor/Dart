import test from 'node:test';
import assert from 'node:assert/strict';
import {
  sanitizeWallet,
  sanitizeLogMeta,
  createStructuredLogger,
  createRequestId
} from '../server/logger.js';

test('sanitizeWallet truncates Stellar addresses while keeping prefix/suffix traceable', () => {
  const wallet = 'GDQ3Z7X2B5V9K8M1N0P4Q3R2S1T0U9V8W7X6Y5Z4A3B2C1D0E9F8A7B6';
  assert.equal(sanitizeWallet(wallet), 'GDQ3Z7...A7B6');
  assert.equal(sanitizeWallet(null), null);
});

test('sanitizeLogMeta redacts secrets, tokens, OTP codes, and plaintext emails', () => {
  const cleaned = sanitizeLogMeta({
    route: '/api/auth/verify-code',
    statusCode: 400,
    latencyMs: 14,
    email: 'builder@stellar.org',
    contact: 'other@example.com',
    accessToken: 'gho_secret_token_123',
    clientSecret: 'super-secret',
    devCode: '482910',
    voterWallet: 'GDQ3Z7X2B5V9K8M1N0P4Q3R2S1T0U9V8W7X6Y5Z4A3B2C1D0E9F8A7B6'
  });

  assert.equal(cleaned.email, '[REDACTED_EMAIL]');
  assert.equal(cleaned.contact, '[REDACTED_EMAIL]');
  assert.equal(cleaned.accessToken, '[REDACTED]');
  assert.equal(cleaned.clientSecret, '[REDACTED]');
  assert.equal(cleaned.devCode, '[REDACTED]');
  assert.equal(cleaned.voterWallet, 'GDQ3Z7...A7B6');
  assert.equal(cleaned.statusCode, 400);
  assert.equal(cleaned.latencyMs, 14);
});

test('createStructuredLogger emits parseable JSON with timestamp, level, event, and requestId', () => {
  const lines = [];
  const log = createStructuredLogger(line => lines.push(line));
  const reqId = createRequestId();

  log.info('vote.cast', {
    requestId: reqId,
    route: '/api/votes',
    method: 'POST',
    statusCode: 201,
    latencyMs: 22,
    projectId: 'proj_solaris',
    voterWallet: 'GDQ3Z7X2B5V9K8M1N0P4Q3R2S1T0U9V8W7X6Y5Z4A3B2C1D0E9F8A7B6'
  });

  assert.equal(lines.length, 1);
  const parsed = JSON.parse(lines[0]);
  assert.equal(parsed.level, 'info');
  assert.equal(parsed.event, 'vote.cast');
  assert.equal(parsed.requestId, reqId);
  assert.equal(parsed.route, '/api/votes');
  assert.equal(parsed.statusCode, 201);
  assert.equal(parsed.latencyMs, 22);
  assert.equal(parsed.voterWallet, 'GDQ3Z7...A7B6');
  assert.ok(!Number.isNaN(Date.parse(parsed.timestamp)));
});
