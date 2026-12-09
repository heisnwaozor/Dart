/**
 * Sliding-window in-memory rate limiter keyed by IP and wallet address.
 * Designed for vote, project submission, and auth verification endpoints.
 */
export const DEFAULT_ROUTE_LIMITS = {
  votes: { windowMs: 60_000, maxRequests: 10 },
  projects: { windowMs: 60_000, maxRequests: 5 },
  auth: { windowMs: 60_000, maxRequests: 15 },
};

export class SlidingWindowRateLimiter {
  constructor(limits = DEFAULT_ROUTE_LIMITS) {
    this.limits = { ...DEFAULT_ROUTE_LIMITS, ...limits };
    /** @type {Map<string, number[]>} */
    this.buckets = new Map();
  }

  /**
   * Checks and records a single hit for a key within a sliding window.
   */
  consume(bucketKey, policy, now = Date.now()) {
    const windowStart = now - policy.windowMs;
    const timestamps = (this.buckets.get(bucketKey) || []).filter((ts) => ts > windowStart);

    if (timestamps.length >= policy.maxRequests) {
      const oldestInWindow = timestamps[0];
      const retryAfterMs = Math.max(1000, oldestInWindow + policy.windowMs - now);
      const retryAfterSeconds = Math.ceil(retryAfterMs / 1000);
      this.buckets.set(bucketKey, timestamps);
      return {
        allowed: false,
        limit: policy.maxRequests,
        remaining: 0,
        retryAfterSeconds,
        resetAt: Math.ceil((oldestInWindow + policy.windowMs) / 1000),
      };
    }

    timestamps.push(now);
    this.buckets.set(bucketKey, timestamps);
    return {
      allowed: true,
      limit: policy.maxRequests,
      remaining: Math.max(0, policy.maxRequests - timestamps.length),
      retryAfterSeconds: 0,
      resetAt: Math.ceil((now + policy.windowMs) / 1000),
    };
  }

  /**
   * Evaluates rate limits for both client IP and optional wallet address.
   */
  checkRequest({ routeGroup, ip, wallet, now = Date.now() }) {
    const policy = this.limits[routeGroup];
    if (!policy) {
      return { allowed: true, limit: Infinity, remaining: Infinity, retryAfterSeconds: 0, resetAt: 0 };
    }

    const normalizedIp = String(ip || '127.0.0.1').split(',')[0].trim().toLowerCase();
    const ipResult = this.consume(`${routeGroup}:ip:${normalizedIp}`, policy, now);
    if (!ipResult.allowed) {
      return { ...ipResult, scope: 'ip' };
    }

    if (wallet && typeof wallet === 'string' && wallet.trim().length > 0) {
      const normalizedWallet = wallet.trim().toLowerCase();
      const walletResult = this.consume(`${routeGroup}:wallet:${normalizedWallet}`, policy, now);
      if (!walletResult.allowed) {
        return { ...walletResult, scope: 'wallet' };
      }
      return {
        ...walletResult,
        remaining: Math.min(ipResult.remaining, walletResult.remaining),
        scope: 'ip+wallet',
      };
    }

    return { ...ipResult, scope: 'ip' };
  }

  reset() {
    this.buckets.clear();
  }
}

export function extractClientIp(req) {
  const forwarded = req?.headers?.['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim().length > 0) {
    return forwarded.split(',')[0].trim();
  }
  return req?.socket?.remoteAddress || '127.0.0.1';
}

export function resolveRateLimitGroup(pathname, method) {
  if (method !== 'POST') return null;
  if (pathname === '/api/votes' || pathname === '/votes') return 'votes';
  if (pathname === '/api/projects' || pathname === '/projects') return 'projects';
  if (
    pathname === '/api/auth/send-verification' ||
    pathname === '/api/auth/verify-code' ||
    pathname === '/api/auth/github' ||
    pathname === '/api/auth/register'
  ) {
    return 'auth';
  }
  return null;
}

export const defaultRateLimiter = new SlidingWindowRateLimiter();

export function applyRateLimitMiddleware(req, res, { pathname, method, wallet, limiter = defaultRateLimiter, onBlocked } = {}) {
  const routeGroup = resolveRateLimitGroup(pathname, method);
  if (!routeGroup) return true;
  const result = limiter.checkRequest({
    routeGroup,
    ip: extractClientIp(req),
    wallet,
  });
  res.setHeader('X-RateLimit-Limit', String(result.limit));
  res.setHeader('X-RateLimit-Remaining', String(result.remaining));
  res.setHeader('X-RateLimit-Reset', String(result.resetAt));
  if (!result.allowed) {
    res.setHeader('Retry-After', String(result.retryAfterSeconds));
    const payload = {
      ok: false,
      error: `Too many requests on ${routeGroup} endpoint. Please retry after ${result.retryAfterSeconds}s.`,
      retryAfter: result.retryAfterSeconds,
    };
    if (onBlocked) {
      onBlocked(payload, result);
    } else {
      res.statusCode = 429;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify(payload));
    }
    return false;
  }
  return true;
}
