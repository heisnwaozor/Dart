import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { Readable } from 'node:stream';
import {
  ERROR_CODES,
  createErrorEnvelope,
  sendApiError,
  createRateLimiter
} from '../server/errors.js';
import verifyCodeHandler from '../api/auth/verify-code.js';
import sendVerificationHandler from '../api/auth/send-verification.js';
import githubHandler from '../api/auth/github.js';

function mockReq(method, url, body, headers = {}) {
  const payload = body === undefined ? '' : typeof body === 'string' ? body : JSON.stringify(body);
  const stream = Readable.from(payload ? [Buffer.from(payload)] : []);
  stream.method = method;
  stream.url = url;
  stream.headers = headers;
  stream.socket = { remoteAddress: '127.0.0.1' };
  return stream;
}

function mockRes() {
  const headers = {};
  let rawBody = '';
  return {
    statusCode: 200,
    setHeader(k, v) {
      headers[k.toLowerCase()] = v;
    },
    getHeader(k) {
      return headers[k.toLowerCase()];
    },
    end(chunk = '') {
      rawBody += chunk;
    },
    json() {
      return JSON.parse(rawBody);
    }
  };
}

function mockVercelRes() {
  return {
    statusCode: 200,
    headers: {},
    body: null,
    setHeader(k, v) {
      this.headers[k.toLowerCase()] = v;
    },
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(data) {
      this.body = data;
      return this;
    },
    end() {
      return this;
    }
  };
}

test('createErrorEnvelope produces consistent { ok: false, code, error, details? } structure', () => {
  const simple = createErrorEnvelope(ERROR_CODES.VALIDATION_ERROR, 'Invalid email');
  assert.deepEqual(simple, {
    ok: false,
    code: 'VALIDATION_ERROR',
    error: 'Invalid email'
  });
  assert.equal('details' in simple, false);

  const detailed = createErrorEnvelope(ERROR_CODES.ALREADY_VOTED, 'Already voted', {
    existingProjectId: 'proj_1'
  });
  assert.deepEqual(detailed, {
    ok: false,
    code: 'ALREADY_VOTED',
    error: 'Already voted',
    details: { existingProjectId: 'proj_1' }
  });
});

test('sendApiError sets JSON headers, status code, and standardized envelope', () => {
  const res = mockRes();
  sendApiError(res, 409, ERROR_CODES.ALREADY_VOTED, 'Wallet already voted', { wallet: 'GTEST' });
  assert.equal(res.statusCode, 409);
  assert.equal(res.getHeader('content-type'), 'application/json');
  assert.deepEqual(res.json(), {
    ok: false,
    code: 'ALREADY_VOTED',
    error: 'Wallet already voted',
    details: { wallet: 'GTEST' }
  });
});

test('createRateLimiter enforces sliding window and returns retryAfterSeconds', () => {
  const limiter = createRateLimiter({ windowMs: 10_000, maxRequests: 2 });
  assert.equal(limiter.check('user1', 1000).allowed, true);
  assert.equal(limiter.check('user1', 2000).allowed, true);
  const blocked = limiter.check('user1', 3000);
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.retryAfterSeconds, 8);
  assert.equal(limiter.check('user1', 11_001).allowed, true);
});

test('api/auth/verify-code distinguishes EXPIRED_WINDOW vs INVALID_VERIFICATION_CODE vs VALIDATION_ERROR', async () => {
  const secret = process.env.SESSION_SECRET || 'dart-verification-secret-2026';

  const resMissing = mockVercelRes();
  await verifyCodeHandler({ method: 'POST', body: { email: 'alice@example.com' } }, resMissing);
  assert.equal(resMissing.statusCode, 400);
  assert.equal(resMissing.body.ok, false);
  assert.equal(resMissing.body.code, ERROR_CODES.VALIDATION_ERROR);
  assert.deepEqual(resMissing.body.details.missingFields, ['code']);

  const expiredAt = Date.now() - 10_000;
  const expiredHmac = crypto
    .createHmac('sha256', secret)
    .update(`alice@example.com:123456:${expiredAt}`)
    .digest('hex');
  const resExpired = mockVercelRes();
  await verifyCodeHandler(
    {
      method: 'POST',
      body: {
        email: 'alice@example.com',
        code: '123456',
        verificationToken: `${expiredAt}.${expiredHmac}`
      }
    },
    resExpired
  );
  assert.equal(resExpired.statusCode, 400);
  assert.equal(resExpired.body.ok, false);
  assert.equal(resExpired.body.code, ERROR_CODES.EXPIRED_WINDOW);

  const futureAt = Date.now() + 60_000;
  const resInvalid = mockVercelRes();
  await verifyCodeHandler(
    {
      method: 'POST',
      body: {
        email: 'alice@example.com',
        code: '999999',
        verificationToken: `${futureAt}.0000000000000000000000000000000000000000000000000000000000000000`
      }
    },
    resInvalid
  );
  assert.equal(resInvalid.statusCode, 400);
  assert.equal(resInvalid.body.ok, false);
  assert.equal(resInvalid.body.code, ERROR_CODES.INVALID_VERIFICATION_CODE);
});

test('api/auth/send-verification validates email, rejects bad JSON, and enforces 429 RATE_LIMITED', async () => {
  const resBadJson = mockVercelRes();
  await sendVerificationHandler({ method: 'POST', body: '{invalid' }, resBadJson);
  assert.equal(resBadJson.statusCode, 400);
  assert.equal(resBadJson.body.code, ERROR_CODES.INVALID_JSON);

  const resBadEmail = mockVercelRes();
  await sendVerificationHandler({ method: 'POST', body: { email: 'not-an-email' } }, resBadEmail);
  assert.equal(resBadEmail.statusCode, 400);
  assert.equal(resBadEmail.body.code, ERROR_CODES.VALIDATION_ERROR);

  let lastRes;
  for (let i = 0; i < 11; i++) {
    const res = mockVercelRes();
    await sendVerificationHandler(
      { method: 'POST', body: { email: 'rate-limit-check@example.com', name: 'Tester' } },
      res
    );
    lastRes = res;
  }
  assert.equal(lastRes.statusCode, 429);
  assert.equal(lastRes.body.ok, false);
  assert.equal(lastRes.body.code, ERROR_CODES.RATE_LIMITED);
  assert.ok(lastRes.body.details.retryAfterSeconds >= 1);
});

test('api/auth/github returns standardized METHOD_NOT_ALLOWED, VALIDATION_ERROR, and OAUTH_NOT_CONFIGURED', async () => {
  const resMethod = mockVercelRes();
  await githubHandler({ method: 'GET' }, resMethod);
  assert.equal(resMethod.statusCode, 405);
  assert.equal(resMethod.body.code, ERROR_CODES.METHOD_NOT_ALLOWED);

  const resMissing = mockVercelRes();
  await githubHandler({ method: 'POST', body: {} }, resMissing);
  assert.equal(resMissing.statusCode, 400);
  assert.equal(resMissing.body.code, ERROR_CODES.VALIDATION_ERROR);

  const prev1 = process.env.GITHUB_CLIENT_SECRET;
  const prev2 = process.env.VITE_GITHUB_CLIENT_SECRET;
  delete process.env.GITHUB_CLIENT_SECRET;
  delete process.env.VITE_GITHUB_CLIENT_SECRET;
  try {
    const resNoSecret = mockVercelRes();
    await githubHandler({ method: 'POST', body: { code: 'test-code' } }, resNoSecret);
    assert.equal(resNoSecret.statusCode, 503);
    assert.equal(resNoSecret.body.code, ERROR_CODES.OAUTH_NOT_CONFIGURED);
  } finally {
    if (prev1 !== undefined) process.env.GITHUB_CLIENT_SECRET = prev1;
    if (prev2 !== undefined) process.env.VITE_GITHUB_CLIENT_SECRET = prev2;
  }
});

// Full SQLite-backed handleApiRequest tests (run automatically on Node 22+ / CI)
let apiMod = null;
try {
  apiMod = await import('../server/api.js');
} catch {
  apiMod = null;
}

if (apiMod) {
  const { handleApiRequest, verificationRateLimiter } = apiMod;

  test('server/api.js returns standardized 404, 400 INVALID_JSON, 400 INVALID_SIGNATURE, 409 ALREADY_VOTED, and 403 EXPIRED_WINDOW', async () => {
    verificationRateLimiter.reset();

    const r404 = mockRes();
    await handleApiRequest(mockReq('GET', '/api/users/unknown-wallet'), r404);
    assert.equal(r404.statusCode, 404);
    assert.equal(r404.json().code, ERROR_CODES.NOT_FOUND);

    const rJson = mockRes();
    await handleApiRequest(mockReq('POST', '/api/projects', '{bad'), rJson);
    assert.equal(rJson.statusCode, 400);
    assert.equal(rJson.json().code, ERROR_CODES.INVALID_JSON);

    const rSig = mockRes();
    await handleApiRequest(
      mockReq('POST', '/api/votes', {
        projectId: 'proj_superswap',
        voterWallet: 'GTESTNEWWALLET000000000000000000000000000000000000000001',
        signature: 'short'
      }),
      rSig
    );
    assert.equal(rSig.statusCode, 400);
    assert.equal(rSig.json().code, ERROR_CODES.INVALID_SIGNATURE);

    const rDup = mockRes();
    await handleApiRequest(
      mockReq('POST', '/api/votes', {
        projectId: 'proj_superswap',
        voterWallet: 'GDQ3Z7X2B5V9K8M1N0P4Q3R2S1T0U9V8W7X6Y5Z4A3B2C1D0E9F8A7B6',
        signature: '0123456789abcdef0123456789abcdef'
      }),
      rDup
    );
    assert.equal(rDup.statusCode, 409);
    assert.equal(rDup.json().code, ERROR_CODES.ALREADY_VOTED);

    process.env.VOTING_WINDOW_CLOSED = 'true';
    try {
      const rClosed = mockRes();
      await handleApiRequest(
        mockReq('POST', '/api/votes', {
          projectId: 'proj_superswap',
          voterWallet: 'GNEWWALLET0000000000000000000000000000000000000000000002',
          signature: '0123456789abcdef0123456789abcdef'
        }),
        rClosed
      );
      assert.equal(rClosed.statusCode, 403);
      assert.equal(rClosed.json().code, ERROR_CODES.EXPIRED_WINDOW);
    } finally {
      delete process.env.VOTING_WINDOW_CLOSED;
    }
  });
}
