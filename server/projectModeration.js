import crypto from 'node:crypto';

export function isModerationAdmin(req, env = process.env) {
  const configuredSecret = env?.ADMIN_API_SECRET || env?.ADMIN_SECRET || '';
  if (!configuredSecret) {
    return false;
  }
  const authHeader = req?.headers?.authorization || req?.headers?.Authorization || '';
  const bearer = typeof authHeader === 'string' && authHeader.startsWith('Bearer ')
    ? authHeader.slice(7).trim()
    : '';
  const provided = req?.headers?.['x-admin-secret'] || bearer;
  if (!provided || typeof provided !== 'string') {
    return false;
  }
  const a = Buffer.from(provided, 'utf8');
  const b = Buffer.from(configuredSecret, 'utf8');
  if (a.length !== b.length) {
    return false;
  }
  return crypto.timingSafeEqual(a, b);
}

/**
 * Validates an admin project moderation payload ({ isHidden: boolean, reason?: string }).
 */
export function validateModerationPayload(body) {
  if (!body || typeof body.isHidden !== 'boolean') {
    return { valid: false, error: 'Field "isHidden" (boolean) is required.' };
  }
  const reason = typeof body.reason === 'string' ? body.reason.trim() : '';
  if (body.isHidden && reason.length === 0) {
    return { valid: false, error: 'A non-empty moderation "reason" is required when hiding a project.' };
  }
  return {
    valid: true,
    isHidden: body.isHidden,
    reason: body.isHidden ? reason : null
  };
}

/**
 * Filters hidden/moderated projects out of public grids and leaderboards unless includeHidden is true.
 */
export function filterVisibleProjects(projects, { includeHidden = false } = {}) {
  if (!Array.isArray(projects)) return [];
  if (includeHidden) return [...projects];
  return projects.filter(p => !p.isHidden && p.status !== 'hidden');
}
