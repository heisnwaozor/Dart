import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  createAdminSessionToken,
  verifyAdminSessionToken,
  createAdminState,
  handleAdminApiRequest,
} from '../server/adminAuth.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

function makeDeps(env = { ADMIN_PASSCODE: 'test-organizer-pass-2026', SESSION_SECRET: 'test-session-secret' }) {
  const adminState = createAdminState();
  const sampleUsers = [
    { id: 'u1', name: 'Alice Builder', email: 'alice@example.com', walletAddress: 'GABC123', role: 'builder' },
  ];
  const sampleStats = { engine: 'sqlite', status: 'connected', usersCount: 1, projectsCount: 3, votesCount: 5 };

  let lastStatus = null;
  let lastBody = null;
  const sendJson = (_res, status, data) => {
    lastStatus = status;
    lastBody = data;
  };
  const parseBody = async req => req._body || {};

  return {
    adminState,
    env,
    sendJson,
    parseBody,
    getAllUsers: () => sampleUsers,
    getDatabaseStats: () => sampleStats,
    getLast: () => ({ status: lastStatus, body: lastBody }),
  };
}

test('admin session tokens validate cleanly and reject tampered or expired tokens', () => {
  const env = { ADMIN_PASSCODE: 'org-pass', SESSION_SECRET: 'sec-key' };
  const now = 1_700_000_000_000;
  const { token } = createAdminSessionToken({ ttlMs: 60_000, nowMs: now, env });

  const ok = verifyAdminSessionToken(token, { nowMs: now + 10_000, env });
  assert.equal(ok.valid, true);
  assert.equal(ok.role, 'admin');

  const expired = verifyAdminSessionToken(token, { nowMs: now + 120_000, env });
  assert.equal(expired.valid, false);
  assert.equal(expired.reason, 'expired_token');

  const tampered = verifyAdminSessionToken(`${token.slice(0, -4)}dead`, { nowMs: now + 10_000, env });
  assert.equal(tampered.valid, false);
  assert.equal(tampered.reason, 'invalid_signature');
});

test('unauthenticated visitors are blocked (401) from /api/admin/records and admin actions', async () => {
  const deps = makeDeps();

  await handleAdminApiRequest({ headers: {} }, {}, '/api/admin/records', 'GET', deps);
  assert.equal(deps.getLast().status, 401);
  assert.equal(deps.getLast().body.ok, false);
  assert.equal(deps.getLast().body.users, undefined);

  await handleAdminApiRequest({ headers: {}, _body: { locked: true } }, {}, '/api/admin/voting-lock', 'POST', deps);
  assert.equal(deps.getLast().status, 401);

  await handleAdminApiRequest(
    { headers: {}, _body: { projectId: 'proj_1', hidden: true } },
    {},
    '/api/admin/moderate-project',
    'POST',
    deps
  );
  assert.equal(deps.getLast().status, 401);
});

test('admin login rejects wrong passcode and unlocks records, voting lock, and moderation with valid passcode', async () => {
  const deps = makeDeps();

  // Wrong passcode -> 401
  await handleAdminApiRequest({ headers: {}, _body: { passcode: 'wrong-pass' } }, {}, '/api/admin/login', 'POST', deps);
  assert.equal(deps.getLast().status, 401);

  // Valid passcode -> 200 + sessionToken
  await handleAdminApiRequest(
    { headers: {}, _body: { passcode: 'test-organizer-pass-2026' } },
    {},
    '/api/admin/login',
    'POST',
    deps
  );
  assert.equal(deps.getLast().status, 200);
  const { sessionToken } = deps.getLast().body;
  assert.ok(sessionToken, 'Expected sessionToken on admin login');

  const authHeaders = { authorization: `Bearer ${sessionToken}` };

  // Session check -> 200
  await handleAdminApiRequest({ headers: authHeaders }, {}, '/api/admin/session', 'GET', deps);
  assert.equal(deps.getLast().status, 200);
  assert.equal(deps.getLast().body.authenticated, true);

  // Gated records -> 200 with user list
  await handleAdminApiRequest({ headers: authHeaders }, {}, '/api/admin/records', 'GET', deps);
  assert.equal(deps.getLast().status, 200);
  assert.equal(deps.getLast().body.users.length, 1);
  assert.equal(deps.getLast().body.votingLocked, false);

  // Lock voting -> 200
  await handleAdminApiRequest({ headers: authHeaders, _body: { locked: true } }, {}, '/api/admin/voting-lock', 'POST', deps);
  assert.equal(deps.getLast().status, 200);
  assert.equal(deps.getLast().body.votingLocked, true);
  assert.equal(deps.adminState.votingLocked, true);

  // Moderate project -> 200
  await handleAdminApiRequest(
    { headers: authHeaders, _body: { projectId: 'proj_42', hidden: true } },
    {},
    '/api/admin/moderate-project',
    'POST',
    deps
  );
  assert.equal(deps.getLast().status, 200);
  assert.deepEqual(deps.getLast().body.hiddenProjectIds, ['proj_42']);
});

test('AuditExplorer gates database records behind admin unlock and .env.example documents ADMIN_PASSCODE', () => {
  const auditSrc = fs.readFileSync(path.join(ROOT, 'src', 'components', 'AuditExplorer.tsx'), 'utf8');
  assert.match(auditSrc, /Admin Access Required/);
  assert.match(auditSrc, /DatabaseService\.adminLogin/);
  assert.match(auditSrc, /DatabaseService\.getAdminRecords/);

  const envExample = fs.readFileSync(path.join(ROOT, '.env.example'), 'utf8');
  assert.match(envExample, /ADMIN_PASSCODE=/);
});
