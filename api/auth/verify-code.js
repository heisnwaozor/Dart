import crypto from 'node:crypto';
import { ERROR_CODES, createErrorEnvelope } from '../../server/errors.js';

const VERIFICATION_SECRET = process.env.SESSION_SECRET || 'dart-verification-secret-2026';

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

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json(
      createErrorEnvelope(
        ERROR_CODES.METHOD_NOT_ALLOWED,
        'Only POST requests are supported on this endpoint.',
        { allowedMethods: ['POST'] }
      )
    );
  }

  try {
    let body = req.body;
    if (typeof body === 'string') {
      try {
        body = JSON.parse(body);
      } catch {
        return res.status(400).json(
          createErrorEnvelope(
            ERROR_CODES.INVALID_JSON,
            'Invalid JSON payload. Please check your request body formatting.'
          )
        );
      }
    }

    const email = (body?.email || '').trim().toLowerCase();
    const code = (body?.code || '').trim();
    const verificationToken = body?.verificationToken;

    if (!email || !code) {
      const missingFields = [];
      if (!email) missingFields.push('email');
      if (!code) missingFields.push('code');
      return res.status(400).json(
        createErrorEnvelope(
          ERROR_CODES.VALIDATION_ERROR,
          'Email and 6-digit verification code are required.',
          { missingFields }
        )
      );
    }

    const check = inspectVerificationToken(email, code, verificationToken);
    if (!check.valid) {
      if (check.reason === 'expired') {
        return res.status(400).json(
          createErrorEnvelope(
            ERROR_CODES.EXPIRED_WINDOW,
            'Your verification code has expired. Please request a new code.',
            { expiresAt: check.expiresAt }
          )
        );
      }
      return res.status(400).json(
        createErrorEnvelope(
          ERROR_CODES.INVALID_VERIFICATION_CODE,
          'The verification code is invalid. Please double-check the code or request a new one.',
          { field: 'code' }
        )
      );
    }

    return res.status(200).json({
      ok: true,
      verified: true,
      message: 'Email verified successfully!'
    });
  } catch (err) {
    return res.status(500).json(
      createErrorEnvelope(
        ERROR_CODES.INTERNAL_ERROR,
        err?.message || 'Internal server error while verifying code.'
      )
    );
  }
}
