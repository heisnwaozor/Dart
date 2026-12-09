import test from 'node:test';
import assert from 'node:assert/strict';
import { ERROR_CODES, buildErrorEnvelope, sendError } from '../server/errors.js';

test('buildErrorEnvelope formats standardized error structure with optional details', () => {
  const env = buildErrorEnvelope(ERROR_CODES.INVALID_SIGNATURE, 'Signature check failed', { field: 'signature' });
  assert.deepEqual(env, {
    ok: false,
    code: 'INVALID_SIGNATURE',
    error: 'Signature check failed',
    details: { field: 'signature' },
  });

  const simple = buildErrorEnvelope(ERROR_CODES.NOT_FOUND, 'Project not found');
  assert.deepEqual(simple, {
    ok: false,
    code: 'NOT_FOUND',
    error: 'Project not found',
  });
  assert.equal('details' in simple, false);
});

test('sendError writes status code, JSON content-type, and standardized payload', () => {
  const headers = {};
  let body = '';
  const res = {
    statusCode: 0,
    setHeader: (k, v) => { headers[k] = v; },
    end: (chunk) => { body = chunk; },
  };
  sendError(res, 429, ERROR_CODES.RATE_LIMITED, 'Too many requests', { retryAfterSeconds: 30 });
  assert.equal(res.statusCode, 429);
  assert.equal(headers['Content-Type'], 'application/json');
  const parsed = JSON.parse(body);
  assert.equal(parsed.ok, false);
  assert.equal(parsed.code, 'RATE_LIMITED');
  assert.equal(parsed.details.retryAfterSeconds, 30);
});
