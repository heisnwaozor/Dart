import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SlidingWindowRateLimiter,
  resolveRateLimitGroup,
  applyRateLimitMiddleware,
} from '../server/rateLimiter.js';

function createMockReqRes({ ip = '203.0.113.10' } = {}) {
  const req = {
    headers: { 'x-forwarded-for': ip },
    socket: { remoteAddress: ip },
  };
  const headers = {};
  let responseBody = '';
  const res = {
    statusCode: 200,
    setHeader(name, value) {
      headers[name.toLowerCase()] = value;
    },
    end(chunk) {
      if (chunk) responseBody += chunk;
    },
    getHeaders: () => headers,
    getBody: () => (responseBody ? JSON.parse(responseBody) : null),
  };
  return { req, res };
}

test('resolveRateLimitGroup maps votes, projects, and auth POST routes', () => {
  assert.equal(resolveRateLimitGroup('/api/votes', 'POST'), 'votes');
  assert.equal(resolveRateLimitGroup('/api/projects', 'POST'), 'projects');
  assert.equal(resolveRateLimitGroup('/api/auth/verify-code', 'POST'), 'auth');
  assert.equal(resolveRateLimitGroup('/api/auth/send-verification', 'POST'), 'auth');
  assert.equal(resolveRateLimitGroup('/api/projects', 'GET'), null);
});

test('SlidingWindowRateLimiter allows normal traffic and blocks bursts with Retry-After', () => {
  const limiter = new SlidingWindowRateLimiter({
    votes: { windowMs: 10_000, maxRequests: 3 },
  });
  const base = 1_700_000_000_000;

  for (let i = 0; i < 3; i++) {
    const r = limiter.checkRequest({ routeGroup: 'votes', ip: '198.51.100.1', wallet: 'GWALLET1', now: base + i * 100 });
    assert.equal(r.allowed, true);
  }

  const blocked = limiter.checkRequest({ routeGroup: 'votes', ip: '198.51.100.1', wallet: 'GWALLET1', now: base + 500 });
  assert.equal(blocked.allowed, false);
  assert.ok(blocked.retryAfterSeconds >= 1);

  const recovered = limiter.checkRequest({ routeGroup: 'votes', ip: '198.51.100.1', wallet: 'GWALLET1', now: base + 11_000 });
  assert.equal(recovered.allowed, true);
});

test('SlidingWindowRateLimiter enforces per-wallet limit across rotating IPs', () => {
  const limiter = new SlidingWindowRateLimiter({
    votes: { windowMs: 60_000, maxRequests: 2 },
  });
  const base = 1_700_000_000_000;
  assert.equal(limiter.checkRequest({ routeGroup: 'votes', ip: '10.0.0.1', wallet: 'GWALLET_ROTATE', now: base }).allowed, true);
  assert.equal(limiter.checkRequest({ routeGroup: 'votes', ip: '10.0.0.2', wallet: 'GWALLET_ROTATE', now: base + 100 }).allowed, true);
  const blocked = limiter.checkRequest({ routeGroup: 'votes', ip: '10.0.0.3', wallet: 'GWALLET_ROTATE', now: base + 200 });
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.scope, 'wallet');
});

test('applyRateLimitMiddleware returns HTTP 429 with Retry-After on burst POST /api/votes', () => {
  const limiter = new SlidingWindowRateLimiter({
    votes: { windowMs: 60_000, maxRequests: 2 },
  });
  for (let i = 0; i < 2; i++) {
    const { req, res } = createMockReqRes({ ip: '203.0.113.99' });
    const allowed = applyRateLimitMiddleware(req, res, { pathname: '/api/votes', method: 'POST', wallet: 'GVOTER1', limiter });
    assert.equal(allowed, true);
  }
  const { req, res } = createMockReqRes({ ip: '203.0.113.99' });
  const allowed = applyRateLimitMiddleware(req, res, { pathname: '/api/votes', method: 'POST', wallet: 'GVOTER1', limiter });
  assert.equal(allowed, false);
  assert.equal(res.statusCode, 429);
  assert.ok(Number(res.getHeaders()['retry-after']) >= 1);
  assert.equal(res.getHeaders()['x-ratelimit-remaining'], '0');
});
