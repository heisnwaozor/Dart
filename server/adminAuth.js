import crypto from 'node:crypto';

const DEFAULT_SESSION_TTL_MS = 2 * 60 * 60 * 1000; // 2 hours

function sha256Buffer(value) {
  return crypto.createHash('sha256').update(String(value)).digest();
}

export function timingSafeSecretEqual(candidate, expected) {
  if (!candidate || !expected || typeof candidate !== 'string' || typeof expected !== 'string') {
    return false;
  }
  const a = sha256Buffer(candidate.trim());
  const b = sha256Buffer(expected.trim());
  return crypto.timingSafeEqual(a, b);
}

export function getConfiguredAdminPasscode(env = process.env) {
  const configured = (env.ADMIN_PASSCODE || env.ADMIN_ACCESS_TOKEN || '').trim();
  return configured || null;
}

export function getAdminSigningSecret(env = process.env) {
  return (
    env.ADMIN_SESSION_SECRET ||
    env.SESSION_SECRET ||
    env.ADMIN_PASSCODE ||
    env.ADMIN_ACCESS_TOKEN ||
    'dart-admin-session-signing-key'
  );
}

export function createAdminSessionToken({
  ttlMs = DEFAULT_SESSION_TTL_MS,
  nowMs = Date.now(),
  env = process.env,
} = {}) {
  const expiresAt = nowMs + ttlMs;
  const nonce = crypto.randomBytes(12).toString('hex');
  const payload = `admin:${expiresAt}:${nonce}`;
  const signature = crypto
    .createHmac('sha256', getAdminSigningSecret(env))
    .update(payload)
    .digest('hex');
  return {
    token: `${expiresAt}.${nonce}.${signature}`,
    expiresAt,
  };
}

export function verifyAdminSessionToken(token, { nowMs = Date.now(), env = process.env } = {}) {
  if (!token || typeof token !== 'string') {
    return { valid: false, reason: 'missing_token' };
  }
  const parts = token.trim().split('.');
  if (parts.length !== 3) {
    return { valid: false, reason: 'malformed_token' };
  }
  const [expiresAtStr, nonce, signature] = parts;
  const expiresAt = Number.parseInt(expiresAtStr, 10);
  if (!Number.isFinite(expiresAt) || !nonce || !signature) {
    return { valid: false, reason: 'malformed_token' };
  }
  if (nowMs > expiresAt) {
    return { valid: false, reason: 'expired_token' };
  }
  const payload = `admin:${expiresAt}:${nonce}`;
  const expectedSig = crypto
    .createHmac('sha256', getAdminSigningSecret(env))
    .update(payload)
    .digest('hex');
  if (signature.length !== expectedSig.length) {
    return { valid: false, reason: 'invalid_signature' };
  }
  const valid = crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expectedSig));
  if (!valid) {
    return { valid: false, reason: 'invalid_signature' };
  }
  return { valid: true, role: 'admin', expiresAt };
}

export function extractAdminToken(req) {
  const headers = req?.headers || {};
  const authHeader = headers.authorization || headers.Authorization || '';
  if (typeof authHeader === 'string' && authHeader.toLowerCase().startsWith('bearer ')) {
    return authHeader.slice(7).trim();
  }
  const directHeader = headers['x-admin-token'] || headers['X-Admin-Token'] || '';
  if (typeof directHeader === 'string' && directHeader.trim()) {
    return directHeader.trim();
  }
  return null;
}

export function createAdminState() {
  return {
    votingLocked: false,
    hiddenProjectIds: new Set(),
  };
}

/**
 * Handles /api/admin/* endpoints with backend-verified admin authentication.
 * Returns true if the request was handled, false otherwise.
 */
export async function handleAdminApiRequest(req, res, pathname, method, deps) {
  if (!pathname.startsWith('/api/admin')) {
    return false;
  }

  const {
    sendJson,
    parseBody,
    getAllUsers,
    getDatabaseStats,
    adminState,
    env = process.env,
    nowMs = () => Date.now(),
  } = deps;

  // POST /api/admin/login — verify organizer passcode and issue signed session token
  if (pathname === '/api/admin/login' && method === 'POST') {
    const configured = getConfiguredAdminPasscode(env);
    if (!configured) {
      sendJson(res, 503, {
        ok: false,
        error: 'Admin gate is not configured. Set ADMIN_PASSCODE on the server.',
      });
      return true;
    }

    let body = {};
    try {
      body = await parseBody(req);
    } catch {
      sendJson(res, 400, { ok: false, error: 'Invalid JSON request body.' });
      return true;
    }

    const passcode = typeof body?.passcode === 'string' ? body.passcode : body?.token;
    if (!timingSafeSecretEqual(passcode, configured)) {
      sendJson(res, 401, { ok: false, error: 'Invalid admin credentials.' });
      return true;
    }

    const session = createAdminSessionToken({ nowMs: nowMs(), env });
    sendJson(res, 200, {
      ok: true,
      role: 'admin',
      sessionToken: session.token,
      expiresAt: session.expiresAt,
    });
    return true;
  }

  // All other /api/admin/* routes require a verified admin session token
  const token = extractAdminToken(req);
  const verification = verifyAdminSessionToken(token, { nowMs: nowMs(), env });
  if (!verification.valid) {
    sendJson(res, 401, {
      ok: false,
      error: 'Admin authentication required.',
      code: verification.reason,
    });
    return true;
  }

  // GET /api/admin/session — confirm active admin session
  if (pathname === '/api/admin/session' && method === 'GET') {
    sendJson(res, 200, {
      ok: true,
      authenticated: true,
      role: verification.role,
      expiresAt: verification.expiresAt,
      votingLocked: Boolean(adminState.votingLocked),
      hiddenProjectIds: Array.from(adminState.hiddenProjectIds),
    });
    return true;
  }

  // GET /api/admin/records — gated private user database records & stats
  if (pathname === '/api/admin/records' && method === 'GET') {
    const users = getAllUsers();
    const stats = getDatabaseStats();
    sendJson(res, 200, {
      ok: true,
      users,
      stats,
      votingLocked: Boolean(adminState.votingLocked),
      hiddenProjectIds: Array.from(adminState.hiddenProjectIds),
    });
    return true;
  }

  // POST /api/admin/voting-lock — lock or reopen voting window
  if (pathname === '/api/admin/voting-lock' && method === 'POST') {
    let body = {};
    try {
      body = await parseBody(req);
    } catch {
      sendJson(res, 400, { ok: false, error: 'Invalid JSON request body.' });
      return true;
    }
    if (typeof body?.locked !== 'boolean') {
      sendJson(res, 400, { ok: false, error: 'Field "locked" (boolean) is required.' });
      return true;
    }
    adminState.votingLocked = body.locked;
    sendJson(res, 200, {
      ok: true,
      votingLocked: adminState.votingLocked,
      message: adminState.votingLocked ? 'Voting is now locked by admin.' : 'Voting has been reopened by admin.',
    });
    return true;
  }

  // POST /api/admin/moderate-project — hide or restore a project from public view
  if (pathname === '/api/admin/moderate-project' && method === 'POST') {
    let body = {};
    try {
      body = await parseBody(req);
    } catch {
      sendJson(res, 400, { ok: false, error: 'Invalid JSON request body.' });
      return true;
    }
    const projectId = typeof body?.projectId === 'string' ? body.projectId.trim() : '';
    const hidden = Boolean(body?.hidden);
    if (!projectId) {
      sendJson(res, 400, { ok: false, error: 'Field "projectId" is required.' });
      return true;
    }
    if (hidden) {
      adminState.hiddenProjectIds.add(projectId);
    } else {
      adminState.hiddenProjectIds.delete(projectId);
    }
    sendJson(res, 200, {
      ok: true,
      projectId,
      hidden,
      hiddenProjectIds: Array.from(adminState.hiddenProjectIds),
    });
    return true;
  }

  sendJson(res, 404, { ok: false, error: 'Unknown admin endpoint.' });
  return true;
}
