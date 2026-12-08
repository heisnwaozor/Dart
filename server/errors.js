/**
 * Standardized API error codes and response envelope helpers for Dart backend.
 *
 * Every error response conforms to:
 *   { ok: false, code: string, error: string, details?: Record<string, unknown> }
 */

export const ERROR_CODES = Object.freeze({
  VALIDATION_ERROR: 'VALIDATION_ERROR',
  INVALID_JSON: 'INVALID_JSON',
  EXPIRED_WINDOW: 'EXPIRED_WINDOW',
  INVALID_VERIFICATION_CODE: 'INVALID_VERIFICATION_CODE',
  INVALID_SIGNATURE: 'INVALID_SIGNATURE',
  ALREADY_VOTED: 'ALREADY_VOTED',
  RATE_LIMITED: 'RATE_LIMITED',
  NOT_FOUND: 'NOT_FOUND',
  METHOD_NOT_ALLOWED: 'METHOD_NOT_ALLOWED',
  OAUTH_NOT_CONFIGURED: 'OAUTH_NOT_CONFIGURED',
  OAUTH_EXCHANGE_FAILED: 'OAUTH_EXCHANGE_FAILED',
  INTERNAL_ERROR: 'INTERNAL_ERROR'
});

/**
 * Build a standardized error envelope.
 * @param {string} code
 * @param {string} error
 * @param {Record<string, unknown>} [details]
 */
export function createErrorEnvelope(code, error, details) {
  const envelope = {
    ok: false,
    code: code || ERROR_CODES.INTERNAL_ERROR,
    error: error || 'An unexpected error occurred. Please try again.'
  };
  if (details !== undefined && details !== null) {
    envelope.details = details;
  }
  return envelope;
}

/**
 * Send a standardized JSON error response on a Node http.ServerResponse.
 */
export function sendApiError(res, statusCode, code, error, details) {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS, PUT, DELETE');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.end(JSON.stringify(createErrorEnvelope(code, error, details)));
}

/**
 * Lightweight sliding-window rate limiter for auth and voting endpoints.
 */
export function createRateLimiter({ windowMs = 60_000, maxRequests = 30 } = {}) {
  const buckets = new Map();
  return {
    check(key, now = Date.now()) {
      const k = String(key || 'anonymous');
      const entries = (buckets.get(k) || []).filter((ts) => now - ts < windowMs);
      if (entries.length >= maxRequests) {
        const retryAfterSeconds = Math.max(1, Math.ceil((entries[0] + windowMs - now) / 1000));
        buckets.set(k, entries);
        return { allowed: false, retryAfterSeconds, limit: maxRequests, remaining: 0 };
      }
      entries.push(now);
      buckets.set(k, entries);
      return {
        allowed: true,
        retryAfterSeconds: 0,
        limit: maxRequests,
        remaining: Math.max(0, maxRequests - entries.length)
      };
    },
    reset() {
      buckets.clear();
    }
  };
}
