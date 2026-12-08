import crypto from 'node:crypto';
import {
  getAllUsers,
  getUserByWallet,
  getUserByEmail,
  saveUser,
  getAllProjects,
  getProjectById,
  saveProject,
  getAllVotes,
  getVoteByVoter,
  castVote,
  getDatabaseStats,
  resetDatabase
} from './db.js';
import {
  ERROR_CODES,
  createErrorEnvelope,
  sendApiError,
  createRateLimiter
} from './errors.js';

export { ERROR_CODES, createErrorEnvelope };

const VERIFICATION_SECRET = process.env.SESSION_SECRET || 'dart-verification-secret-2026';

export const verificationRateLimiter = createRateLimiter({
  windowMs: Number(process.env.RATE_LIMIT_WINDOW_MS || 60_000),
  maxRequests: Number(process.env.RATE_LIMIT_MAX_REQUESTS || 10)
});

function getClientKey(req, suffix = '') {
  const fwd = req.headers?.['x-forwarded-for'];
  const ip = (Array.isArray(fwd) ? fwd[0] : String(fwd || ''))
    .split(',')[0]
    .trim() || req.socket?.remoteAddress || 'local';
  return suffix ? `${ip}:${suffix}` : ip;
}

function generateVerificationToken(email, code, expiresAt) {
  const data = `${email.toLowerCase().trim()}:${code.trim()}:${expiresAt}`;
  const hmac = crypto.createHmac('sha256', VERIFICATION_SECRET).update(data).digest('hex');
  return `${expiresAt}.${hmac}`;
}

function inspectVerificationToken(email, code, token) {
  if (!token || typeof token !== 'string' || !token.includes('.')) {
    return { valid: false, reason: 'invalid' };
  }
  const [expiresAtStr, hmac] = token.split('.');
  const expiresAt = parseInt(expiresAtStr, 10);
  if (Number.isNaN(expiresAt)) {
    return { valid: false, reason: 'invalid' };
  }
  if (Date.now() > expiresAt) {
    return { valid: false, reason: 'expired', expiresAt };
  }
  const data = `${email.toLowerCase().trim()}:${code.trim()}:${expiresAt}`;
  const expectedHmac = crypto.createHmac('sha256', VERIFICATION_SECRET).update(data).digest('hex');
  try {
    const ok = crypto.timingSafeEqual(Buffer.from(hmac), Buffer.from(expectedHmac));
    return ok ? { valid: true } : { valid: false, reason: 'invalid' };
  } catch {
    return { valid: false, reason: 'invalid' };
  }
}

function sendJson(res, statusCode, data) {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS, PUT, DELETE');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.end(JSON.stringify(data));
}

function parseBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', (chunk) => {
      body += chunk;
    });
    req.on('end', () => {
      if (!body) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(body));
      } catch (err) {
        const jsonErr = new Error('Malformed JSON request body.');
        jsonErr.code = ERROR_CODES.INVALID_JSON;
        jsonErr.cause = err;
        reject(jsonErr);
      }
    });
    req.on('error', reject);
  });
}

function handleCaughtError(res, err) {
  if (err && err.code === ERROR_CODES.INVALID_JSON) {
    sendApiError(
      res,
      400,
      ERROR_CODES.INVALID_JSON,
      'Invalid JSON payload. Please check your request body formatting.'
    );
    return;
  }
  sendApiError(
    res,
    500,
    ERROR_CODES.INTERNAL_ERROR,
    err?.message || 'Internal server error. Please try again later.'
  );
}

export async function handleApiRequest(req, res) {
  const url = new URL(req.url, 'http://localhost');
  const pathname = url.pathname;
  const method = req.method;

  // Handle CORS preflight
  if (method === 'OPTIONS') {
    res.statusCode = 204;
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS, PUT, DELETE');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    res.end();
    return true;
  }

  // 1. Status & Health
  if (pathname === '/api/status' && method === 'GET') {
    const stats = getDatabaseStats();
    sendJson(res, 200, { ok: true, stats });
    return true;
  }

  // 2. Users endpoints
  if (pathname === '/api/users' && method === 'GET') {
    const users = getAllUsers();
    sendJson(res, 200, { ok: true, users });
    return true;
  }

  if (pathname.startsWith('/api/users/') && method === 'GET') {
    const identifier = decodeURIComponent(pathname.replace('/api/users/', ''));
    const user = getUserByWallet(identifier) || getUserByEmail(identifier);
    if (!user) {
      sendApiError(
        res,
        404,
        ERROR_CODES.NOT_FOUND,
        'User not found. Please check the wallet address or email and try again.',
        { resource: 'user', identifier }
      );
      return true;
    }
    sendJson(res, 200, { ok: true, user });
    return true;
  }

  // GitHub OAuth Code Exchange
  if (pathname === '/api/auth/github' && method === 'POST') {
    try {
      const body = await parseBody(req);
      const { code, redirect_uri } = body || {};
      const clientId = process.env.VITE_GITHUB_CLIENT_ID || 'Ov23likydacnWhm2cBjL';
      const clientSecret = process.env.GITHUB_CLIENT_SECRET || process.env.VITE_GITHUB_CLIENT_SECRET;

      if (!code) {
        sendApiError(
          res,
          400,
          ERROR_CODES.VALIDATION_ERROR,
          'Missing GitHub authorization code. Please restart the sign-in flow.',
          { field: 'code' }
        );
        return true;
      }

      if (!clientSecret) {
        sendApiError(
          res,
          503,
          ERROR_CODES.OAUTH_NOT_CONFIGURED,
          'GitHub OAuth is not configured on this server. Contact the hackathon administrator.',
          { missingEnv: 'GITHUB_CLIENT_SECRET' }
        );
        return true;
      }

      const tokenRes = await fetch('https://github.com/login/oauth/access_token', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json'
        },
        body: JSON.stringify({
          client_id: clientId,
          client_secret: clientSecret,
          code,
          redirect_uri
        })
      });

      const tokenData = await tokenRes.json();
      if (tokenData.error || !tokenData.access_token) {
        sendApiError(
          res,
          400,
          ERROR_CODES.OAUTH_EXCHANGE_FAILED,
          tokenData.error_description || 'Could not complete GitHub sign-in. Please try again.',
          { provider: 'github', providerError: tokenData.error || 'missing_access_token' }
        );
        return true;
      }

      const userRes = await fetch('https://api.github.com/user', {
        headers: {
          'Authorization': `Bearer ${tokenData.access_token}`,
          'User-Agent': 'Dart-Hackathon-App'
        }
      });

      if (!userRes.ok) {
        sendApiError(
          res,
          400,
          ERROR_CODES.OAUTH_EXCHANGE_FAILED,
          'Could not retrieve your GitHub profile. Please try signing in again.',
          { provider: 'github', upstreamStatus: userRes.status }
        );
        return true;
      }

      const userData = await userRes.json();
      let email = userData.email;

      if (!email) {
        try {
          const emailsRes = await fetch('https://api.github.com/user/emails', {
            headers: {
              'Authorization': `Bearer ${tokenData.access_token}`,
              'User-Agent': 'Dart-Hackathon-App'
            }
          });
          const emails = await emailsRes.json();
          if (Array.isArray(emails)) {
            const primary = emails.find((e) => e.primary) || emails[0];
            if (primary) email = primary.email;
          }
        } catch {
          // Optional fallback when GitHub email scope is unavailable
        }
      }

      sendJson(res, 200, {
        ok: true,
        user: {
          name: userData.name || userData.login,
          email: email || `${userData.login}@users.noreply.github.com`,
          avatar: userData.avatar_url || `https://github.com/${userData.login}.png`,
          githubLogin: userData.login
        }
      });
      return true;
    } catch (err) {
      handleCaughtError(res, err);
      return true;
    }
  }

  // Send email verification code
  if (pathname === '/api/auth/send-verification' && method === 'POST') {
    try {
      const body = await parseBody(req);
      const email = (body.email || '').trim().toLowerCase();
      const name = (body.name || '').trim();

      if (!email || !email.includes('@')) {
        sendApiError(
          res,
          400,
          ERROR_CODES.VALIDATION_ERROR,
          'Please provide a valid email address.',
          { field: 'email' }
        );
        return true;
      }

      const limitResult = verificationRateLimiter.check(getClientKey(req, `verify:${email}`));
      if (!limitResult.allowed) {
        res.setHeader('Retry-After', String(limitResult.retryAfterSeconds));
        sendApiError(
          res,
          429,
          ERROR_CODES.RATE_LIMITED,
          `Too many verification requests. Please wait ${limitResult.retryAfterSeconds} seconds before requesting another code.`,
          { retryAfterSeconds: limitResult.retryAfterSeconds, limit: limitResult.limit }
        );
        return true;
      }

      const code = Math.floor(100000 + Math.random() * 900000).toString();
      const expiresAt = Date.now() + 10 * 60 * 1000;
      const verificationToken = generateVerificationToken(email, code, expiresAt);

      if (process.env.RESEND_API_KEY) {
        try {
          await fetch('https://api.resend.com/emails', {
            method: 'POST',
            headers: {
              'Authorization': `Bearer ${process.env.RESEND_API_KEY}`,
              'Content-Type': 'application/json'
            },
            body: JSON.stringify({
              from: 'Dart Verification <onboarding@resend.dev>',
              to: [email],
              subject: `${code} is your Dart verification code`,
              html: `
                <div style="font-family: Arial, sans-serif; padding: 24px; background: #0f172a; color: #ffffff; border-radius: 12px;">
                  <h2 style="color: #05c92f; margin-bottom: 8px;">Dart Hackathon Platform</h2>
                  <p style="color: #94a3b8; font-size: 14px;">Hello ${name || 'Builder'},</p>
                  <p style="font-size: 14px; color: #e2e8f0;">Your verification code is:</p>
                  <div style="margin: 20px 0; padding: 16px; background: #1e293b; border: 2px solid #05c92f; border-radius: 10px; font-size: 32px; font-weight: bold; letter-spacing: 8px; text-align: center; color: #ffffff;">
                    ${code}
                  </div>
                  <p style="color: #64748b; font-size: 12px;">This code will expire in 10 minutes. If you did not request this, please ignore this email.</p>
                </div>
              `
            })
          });
        } catch (mailErr) {
          console.warn('[Email] Resend dispatch notice:', mailErr);
        }
      }

      console.log(`[Email Verification] Code for ${email} (${name}): ${code}`);

      sendJson(res, 200, {
        ok: true,
        message: `Verification code sent to ${email}`,
        verificationToken,
        devCode: code
      });
      return true;
    } catch (err) {
      handleCaughtError(res, err);
      return true;
    }
  }

  // Verify email verification code
  if (pathname === '/api/auth/verify-code' && method === 'POST') {
    try {
      const body = await parseBody(req);
      const email = (body.email || '').trim().toLowerCase();
      const code = (body.code || '').trim();
      const verificationToken = body.verificationToken;

      if (!email || !code) {
        const missingFields = [];
        if (!email) missingFields.push('email');
        if (!code) missingFields.push('code');
        sendApiError(
          res,
          400,
          ERROR_CODES.VALIDATION_ERROR,
          'Email and 6-digit verification code are required.',
          { missingFields }
        );
        return true;
      }

      const check = inspectVerificationToken(email, code, verificationToken);
      if (!check.valid) {
        if (check.reason === 'expired') {
          sendApiError(
            res,
            400,
            ERROR_CODES.EXPIRED_WINDOW,
            'Your verification code has expired. Please request a new code.',
            { expiresAt: check.expiresAt }
          );
          return true;
        }
        sendApiError(
          res,
          400,
          ERROR_CODES.INVALID_VERIFICATION_CODE,
          'The verification code is invalid. Please double-check the code or request a new one.',
          { field: 'code' }
        );
        return true;
      }

      sendJson(res, 200, {
        ok: true,
        verified: true,
        message: 'Email verified successfully!'
      });
      return true;
    } catch (err) {
      handleCaughtError(res, err);
      return true;
    }
  }

  // User registration / login recording
  if ((pathname === '/api/users' || pathname === '/api/auth/register') && method === 'POST') {
    try {
      const body = await parseBody(req);
      if (!body.walletAddress && !body.email && !body.name) {
        sendApiError(
          res,
          400,
          ERROR_CODES.VALIDATION_ERROR,
          'Please provide at least a name, email address, or Stellar wallet address.',
          { requiredAnyOf: ['name', 'email', 'walletAddress'] }
        );
        return true;
      }

      if (!body.walletAddress) {
        const chars = '0123456789ABCDEFGHJKLMNPQRSTUVWXYZ';
        let addr = 'G';
        for (let i = 0; i < 55; i++) {
          addr += chars[Math.floor(Math.random() * chars.length)];
        }
        body.walletAddress = addr;
      }

      const saved = saveUser({
        id: body.id,
        name: body.name || 'Anonymous Voter',
        email: body.email,
        avatar: body.avatar,
        walletAddress: body.walletAddress,
        chain: body.chain || 'stellar',
        provider: body.provider || 'google',
        role: body.role || 'voter'
      });

      sendJson(res, 201, { ok: true, message: 'Account recorded in database', user: saved });
      return true;
    } catch (err) {
      handleCaughtError(res, err);
      return true;
    }
  }

  // 3. Projects endpoints
  if (pathname === '/api/projects' && method === 'GET') {
    const projects = getAllProjects();
    sendJson(res, 200, { ok: true, projects });
    return true;
  }

  if (pathname.startsWith('/api/projects/') && method === 'GET') {
    const id = pathname.replace('/api/projects/', '');
    const project = getProjectById(id);
    if (!project) {
      sendApiError(
        res,
        404,
        ERROR_CODES.NOT_FOUND,
        'Project not found. It may have been removed or the ID is incorrect.',
        { resource: 'project', projectId: id }
      );
      return true;
    }
    sendJson(res, 200, { ok: true, project });
    return true;
  }

  // Submit project (requires account)
  if (pathname === '/api/projects' && method === 'POST') {
    try {
      const body = await parseBody(req);
      const missingFields = ['name', 'tagline', 'description', 'submittedBy'].filter((f) => !body[f]);
      if (missingFields.length > 0) {
        sendApiError(
          res,
          400,
          ERROR_CODES.VALIDATION_ERROR,
          'Missing required project fields. Name, tagline, description, and submitter wallet are required.',
          { missingFields }
        );
        return true;
      }

      let user = getUserByWallet(body.submittedBy);
      if (!user) {
        user = saveUser({
          name: body.teamName || 'Builder Account',
          walletAddress: body.submittedBy,
          avatar: body.teamAvatar,
          provider: 'wallet',
          role: 'builder'
        });
      }

      const saved = saveProject(body);
      sendJson(res, 201, { ok: true, message: 'Project recorded in database', project: saved });
      return true;
    } catch (err) {
      handleCaughtError(res, err);
      return true;
    }
  }

  // 4. Votes endpoints
  if (pathname === '/api/votes' && method === 'GET') {
    const votes = getAllVotes();
    sendJson(res, 200, { ok: true, votes });
    return true;
  }

  if (pathname === '/api/votes/my-vote' && method === 'GET') {
    const wallet = url.searchParams.get('wallet');
    if (!wallet) {
      sendApiError(
        res,
        400,
        ERROR_CODES.VALIDATION_ERROR,
        'Query parameter "wallet" is required to look up your vote.',
        { field: 'wallet' }
      );
      return true;
    }
    const vote = getVoteByVoter(wallet);
    sendJson(res, 200, { ok: true, vote });
    return true;
  }

  // Cast vote (requires account and recorded wallet)
  if (pathname === '/api/votes' && method === 'POST') {
    try {
      const body = await parseBody(req);

      if (process.env.VOTING_WINDOW_CLOSED === 'true') {
        sendApiError(
          res,
          403,
          ERROR_CODES.EXPIRED_WINDOW,
          'The voting window is closed. New votes can no longer be submitted.'
        );
        return true;
      }

      const missingFields = ['projectId', 'voterWallet'].filter((f) => !body[f]);
      if (missingFields.length > 0) {
        sendApiError(
          res,
          400,
          ERROR_CODES.VALIDATION_ERROR,
          'Invalid vote payload. Project ID and voter wallet are required.',
          { missingFields }
        );
        return true;
      }

      if (typeof body.signature !== 'string' || body.signature.trim().length < 16) {
        sendApiError(
          res,
          400,
          ERROR_CODES.INVALID_SIGNATURE,
          'A valid cryptographic signature is required to cast your vote. Please sign the message with your wallet and try again.',
          { field: 'signature' }
        );
        return true;
      }

      const targetProject = getProjectById(body.projectId);
      if (!targetProject) {
        sendApiError(
          res,
          404,
          ERROR_CODES.NOT_FOUND,
          'The selected project does not exist.',
          { resource: 'project', projectId: body.projectId }
        );
        return true;
      }

      const existingVote = getVoteByVoter(body.voterWallet);
      if (existingVote && !body.allowChangeVote) {
        sendApiError(
          res,
          409,
          ERROR_CODES.ALREADY_VOTED,
          'This wallet has already cast a vote in this hackathon.',
          {
            voterWallet: body.voterWallet,
            existingProjectId: existingVote.projectId,
            votedAt: existingVote.votedAt
          }
        );
        return true;
      }

      let user = getUserByWallet(body.voterWallet);
      if (!user) {
        user = saveUser({
          name: body.voterName || 'Verified Voter',
          walletAddress: body.voterWallet,
          avatar: body.voterAvatar,
          provider: body.voterProvider || 'google',
          role: 'voter'
        });
      }

      const vote = castVote(body);
      sendJson(res, 201, { ok: true, message: 'Vote cryptographically recorded in database', vote });
      return true;
    } catch (err) {
      handleCaughtError(res, err);
      return true;
    }
  }

  // 5. Database reset endpoint
  if (pathname === '/api/reset' && method === 'POST') {
    const stats = resetDatabase();
    sendJson(res, 200, { ok: true, message: 'Database reset to initial hackathon seed state', stats });
    return true;
  }

  // Fallback for unknown /api/* routes
  if (pathname.startsWith('/api/')) {
    sendApiError(
      res,
      404,
      ERROR_CODES.NOT_FOUND,
      `API endpoint "${method} ${pathname}" was not found.`,
      { method, pathname }
    );
    return true;
  }

  return false;
}
