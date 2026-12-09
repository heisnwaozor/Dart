/**
 * Centralized environment configuration and startup validation for
 * development, staging, and production profiles.
 */
const VALID_ENVS = new Set(['development', 'staging', 'production', 'test']);
const INSECURE_SESSION_SECRETS = new Set([
  '',
  'dart-verification-secret-2026',
  'changeme',
  'secret',
  'dev-secret',
]);

export function loadServerConfig(env = process.env) {
  const rawEnv = (env.APP_ENV || env.NODE_ENV || 'development').trim().toLowerCase();
  if (!VALID_ENVS.has(rawEnv)) {
    throw new Error(
      `Invalid APP_ENV/NODE_ENV "${rawEnv}". Expected one of: development, staging, production, test.`
    );
  }

  const isProduction = rawEnv === 'production';
  const isStaging = rawEnv === 'staging';
  const isStrict = isProduction || isStaging;

  const port = Number(env.PORT || (isProduction ? 8080 : 5173));
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`Invalid PORT "${env.PORT}". Expected an integer between 1 and 65535.`);
  }

  const sessionSecret = (env.SESSION_SECRET || (isStrict ? '' : 'dart-verification-secret-2026')).trim();
  const corsAllowedOrigins = (env.CORS_ALLOWED_ORIGINS || (isStrict ? '' : 'http://localhost:5173'))
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);

  const errors = [];
  if (isStrict) {
    if (!sessionSecret || INSECURE_SESSION_SECRETS.has(sessionSecret) || sessionSecret.length < 32) {
      errors.push('SESSION_SECRET must be set to a strong secret (>= 32 chars) in staging/production');
    }
    if (corsAllowedOrigins.length === 0 || corsAllowedOrigins.includes('*')) {
      errors.push('CORS_ALLOWED_ORIGINS must specify explicit allowed origins (no wildcard *) in staging/production');
    }
  }

  if (errors.length > 0) {
    throw new Error(`Environment configuration validation failed for "${rawEnv}":\n- ${errors.join('\n- ')}`);
  }

  return Object.freeze({
    env: rawEnv,
    isProduction,
    isStaging,
    isDevelopment: rawEnv === 'development',
    port,
    sessionSecret,
    corsAllowedOrigins,
    databaseFile: (env.DART_DB_FILE || 'dart.sqlite').trim(),
    githubClientId: (env.VITE_GITHUB_CLIENT_ID || '').trim(),
    githubClientSecret: (env.GITHUB_CLIENT_SECRET || env.VITE_GITHUB_CLIENT_SECRET || '').trim(),
    resendApiKey: (env.RESEND_API_KEY || '').trim(),
    exposeDevVerificationCode: !isStrict,
  });
}
