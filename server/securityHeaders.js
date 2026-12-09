/**
 * Configurable CORS allowlist and standard HTTP security headers for Dart API.
 */
export const DEFAULT_DEV_ORIGINS = [
  'http://localhost:5173',
  'http://127.0.0.1:5173',
];

export const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
};

export function parseAllowedOrigins(env = process.env) {
  const origins = new Set();
  const configured = env.CORS_ALLOWED_ORIGINS || '';
  for (const raw of configured.split(',')) {
    const trimmed = raw.trim().replace(/\/+$/, '');
    if (trimmed && trimmed !== '*') {
      origins.add(trimmed);
    }
  }

  if (env.FRONTEND_URL) {
    origins.add(env.FRONTEND_URL.trim().replace(/\/+$/, ''));
  }

  if (env.VERCEL_URL) {
    const vercelOrigin = env.VERCEL_URL.startsWith('http')
      ? env.VERCEL_URL.trim().replace(/\/+$/, '')
      : `https://${env.VERCEL_URL.trim().replace(/\/+$/, '')}`;
    origins.add(vercelOrigin);
  }

  if ((env.NODE_ENV || 'development') !== 'production' || origins.size === 0) {
    for (const devOrigin of DEFAULT_DEV_ORIGINS) {
      origins.add(devOrigin);
    }
  }

  return origins;
}

export function isOriginAllowed(origin, allowedOrigins) {
  if (!origin) return true; // Same-origin or non-browser requests without Origin header
  const normalized = String(origin).trim().replace(/\/+$/, '');
  return allowedOrigins.has(normalized);
}

export function applySecurityHeaders(res) {
  for (const [header, value] of Object.entries(SECURITY_HEADERS)) {
    res.setHeader(header, value);
  }
}

export function applyCorsHeaders(req, res, env = process.env) {
  applySecurityHeaders(res);
  const origin = req?.headers?.origin;
  const allowedOrigins = parseAllowedOrigins(env);

  res.setHeader('Vary', 'Origin');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS, PUT, DELETE');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  if (!origin) {
    return { allowed: true, origin: null };
  }

  const normalized = String(origin).trim().replace(/\/+$/, '');
  if (!isOriginAllowed(normalized, allowedOrigins)) {
    return { allowed: false, origin: normalized };
  }

  res.setHeader('Access-Control-Allow-Origin', normalized);
  return { allowed: true, origin: normalized };
}
