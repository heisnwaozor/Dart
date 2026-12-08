import { ERROR_CODES, createErrorEnvelope } from '../../server/errors.js';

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
    const { code, redirect_uri } = body || {};

    const clientId = process.env.VITE_GITHUB_CLIENT_ID || 'Ov23likydacnWhm2cBjL';
    const clientSecret = process.env.GITHUB_CLIENT_SECRET || process.env.VITE_GITHUB_CLIENT_SECRET;

    if (!code) {
      return res.status(400).json(
        createErrorEnvelope(
          ERROR_CODES.VALIDATION_ERROR,
          'Missing GitHub authorization code. Please restart the sign-in flow.',
          { field: 'code' }
        )
      );
    }

    if (!clientSecret) {
      return res.status(503).json(
        createErrorEnvelope(
          ERROR_CODES.OAUTH_NOT_CONFIGURED,
          'GitHub OAuth is not configured on this server. Contact the hackathon administrator.',
          { missingEnv: 'GITHUB_CLIENT_SECRET' }
        )
      );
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
      return res.status(400).json(
        createErrorEnvelope(
          ERROR_CODES.OAUTH_EXCHANGE_FAILED,
          tokenData.error_description || 'Could not complete GitHub sign-in. Please try again.',
          { provider: 'github', providerError: tokenData.error || 'missing_access_token' }
        )
      );
    }

    const userRes = await fetch('https://api.github.com/user', {
      headers: {
        'Authorization': `Bearer ${tokenData.access_token}`,
        'User-Agent': 'Dart-Hackathon-App'
      }
    });

    if (!userRes.ok) {
      return res.status(400).json(
        createErrorEnvelope(
          ERROR_CODES.OAUTH_EXCHANGE_FAILED,
          'Could not retrieve your GitHub profile. Please try signing in again.',
          { provider: 'github', upstreamStatus: userRes.status }
        )
      );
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
        // Optional fallback
      }
    }

    return res.status(200).json({
      ok: true,
      user: {
        name: userData.name || userData.login,
        email: email || `${userData.login}@users.noreply.github.com`,
        avatar: userData.avatar_url || `https://github.com/${userData.login}.png`,
        githubLogin: userData.login
      }
    });
  } catch (err) {
    return res.status(500).json(
      createErrorEnvelope(
        ERROR_CODES.INTERNAL_ERROR,
        err?.message || 'Internal server error during GitHub sign-in.'
      )
    );
  }
}
