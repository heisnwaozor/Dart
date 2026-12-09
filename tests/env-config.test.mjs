import test from 'node:test';
import assert from 'node:assert/strict';
import { loadServerConfig } from '../server/config.js';

test('loadServerConfig provides safe development defaults', () => {
  const cfg = loadServerConfig({ NODE_ENV: 'development' });
  assert.equal(cfg.env, 'development');
  assert.equal(cfg.isDevelopment, true);
  assert.equal(cfg.port, 5173);
  assert.deepEqual(cfg.corsAllowedOrigins, ['http://localhost:5173']);
  assert.equal(cfg.exposeDevVerificationCode, true);
});

test('loadServerConfig fails fast in production when required secrets are missing', () => {
  assert.throws(
    () => loadServerConfig({ APP_ENV: 'production' }),
    /SESSION_SECRET.*CORS_ALLOWED_ORIGINS/s
  );
});

test('loadServerConfig rejects wildcard CORS and short SESSION_SECRET in staging', () => {
  assert.throws(
    () =>
      loadServerConfig({
        APP_ENV: 'staging',
        SESSION_SECRET: 'too-short',
        CORS_ALLOWED_ORIGINS: '*',
      }),
    /Environment configuration validation failed for "staging"/
  );
});

test('loadServerConfig accepts valid production configuration', () => {
  const cfg = loadServerConfig({
    APP_ENV: 'production',
    PORT: '8080',
    SESSION_SECRET: 'a-very-strong-production-secret-key-with-more-than-32-chars',
    CORS_ALLOWED_ORIGINS: 'https://dart.vercel.app,https://app.dart.xyz',
    RESEND_API_KEY: 're_test_123',
  });
  assert.equal(cfg.isProduction, true);
  assert.equal(cfg.port, 8080);
  assert.equal(cfg.exposeDevVerificationCode, false);
  assert.deepEqual(cfg.corsAllowedOrigins, ['https://dart.vercel.app', 'https://app.dart.xyz']);
});

test('loadServerConfig rejects invalid APP_ENV and PORT', () => {
  assert.throws(() => loadServerConfig({ APP_ENV: 'invalid-env' }), /Invalid APP_ENV/);
  assert.throws(() => loadServerConfig({ NODE_ENV: 'development', PORT: '99999' }), /Invalid PORT/);
});
