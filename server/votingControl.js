import crypto from 'node:crypto';

export function isAuthorizedAdmin(req, env = process.env) {
  const configuredSecret = env?.ADMIN_API_SECRET || env?.ADMIN_SECRET || '';
  if (!configuredSecret) {
    return false;
  }
  const authHeader = req?.headers?.authorization || req?.headers?.Authorization || '';
  const bearer = typeof authHeader === 'string' && authHeader.startsWith('Bearer ')
    ? authHeader.slice(7).trim()
    : '';
  const headerSecret = req?.headers?.['x-admin-secret'] || bearer;
  if (!headerSecret || typeof headerSecret !== 'string') {
    return false;
  }
  const a = Buffer.from(headerSecret, 'utf8');
  const b = Buffer.from(configuredSecret, 'utf8');
  if (a.length !== b.length) {
    return false;
  }
  return crypto.timingSafeEqual(a, b);
}

export function createVotingWindowStore(initialState = { isOpen: true, reason: null, updatedAt: null }) {
  let state = {
    isOpen: Boolean(initialState.isOpen),
    reason: initialState.reason || null,
    updatedAt: initialState.updatedAt || null
  };

  return {
    getStatus: () => ({ ...state }),
    setStatus: ({ isOpen, reason = null, updatedAt = new Date().toISOString() }) => {
      if (typeof isOpen !== 'boolean') {
        throw new Error('isOpen must be a boolean');
      }
      state = {
        isOpen,
        reason: reason ? String(reason).trim() : null,
        updatedAt
      };
      return { ...state };
    }
  };
}
