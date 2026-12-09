import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseAllowedOrigins,
  applyCorsHeaders,
  SECURITY_HEADERS,
} from '../server/securityHeaders.js';

function createMockRes() {
  const headers = {};
  return {
    setHeader(name, value) {
      headers[name.toLowerCase()] = value;
    },
    getHeaders: () => headers,
  };
}

test('parseAllowedOrigins never includes wildcard * and supports env + Vercel origins', () => {
  const origins = parseAllowedOrigins({
    NODE_ENV: 'production',
    CORS_ALLOWED_ORIGINS: 'https://dart.vercel.app/, *, https://app.dart.xyz',
    VERCEL_URL: 'dart-preview.vercel.app',
  });
  assert.equal(origins.has('*'), false);
  assert.equal(origins.has('https://dart.vercel.app'), true);
  assert.equal(origins.has('https://app.dart.xyz'), true);
  assert.equal(origins.has('https://dart-preview.vercel.app'), true);
});

test('applyCorsHeaders allows configured origin and attaches security headers', () => {
  const res = createMockRes();
  const result = applyCorsHeaders(
    { headers: { origin: 'http://localhost:5173' } },
    res,
    { NODE_ENV: 'development' }
  );
  assert.equal(result.allowed, true);
  const h = res.getHeaders();
  assert.equal(h['access-control-allow-origin'], 'http://localhost:5173');
  assert.equal(h['x-content-type-options'], SECURITY_HEADERS['X-Content-Type-Options']);
  assert.equal(h['x-frame-options'], 'DENY');
  assert.equal(h['referrer-policy'], 'strict-origin-when-cross-origin');
});

test('applyCorsHeaders blocks unauthorized origins and omits ACAO header', () => {
  const res = createMockRes();
  const result = applyCorsHeaders(
    { headers: { origin: 'https://evil.example.com' } },
    res,
    { NODE_ENV: 'production', CORS_ALLOWED_ORIGINS: 'https://dart.vercel.app' }
  );
  assert.equal(result.allowed, false);
  const h = res.getHeaders();
  assert.equal(h['access-control-allow-origin'], undefined);
  assert.equal(h['x-frame-options'], 'DENY');
  assert.equal(h['x-content-type-options'], 'nosniff');
});
