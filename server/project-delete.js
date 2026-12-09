/**
 * Extract caller wallet from Authorization Bearer/Wallet or x-wallet-address header.
 */
export function extractCallerWallet(headers = {}) {
  const normalized = {};
  for (const [k, v] of Object.entries(headers || {})) {
    normalized[k.toLowerCase()] = Array.isArray(v) ? v[0] : v;
  }
  const auth = typeof normalized.authorization === 'string' ? normalized.authorization.trim() : '';
  if (auth) {
    const m = auth.match(/^(?:Bearer|Wallet)\s+(.+)$/i);
    if (m && m[1].trim()) return m[1].trim();
  }
  const xw = typeof normalized['x-wallet-address'] === 'string' ? normalized['x-wallet-address'].trim() : '';
  return xw || null;
}

/**
 * Filter out soft-deleted/archived projects from public listings.
 */
export function excludeArchivedProjects(projects = []) {
  return projects.filter((p) => p && !p.deletedAt && p.status !== 'archived');
}

/**
 * Soft-delete (archive) a project if the caller is the original owner or an admin.
 *
 * @param {string} id
 * @param {Record<string, string | string[] | undefined>} headers
 * @param {{ findProjectById: Function, findUserByWallet: Function, persistProject: Function, adminWallets?: string[], nowMs?: number }} deps
 */
export function softDeleteProject(id, headers, deps) {
  const callerWallet = extractCallerWallet(headers);
  if (!callerWallet) {
    return { statusCode: 401, body: { ok: false, error: 'Unauthorized: authentication required.' } };
  }

  const project = deps.findProjectById(id);
  if (!project) {
    return { statusCode: 404, body: { ok: false, error: `Project '${id}' not found` } };
  }

  const ownerWallet = String(project.submittedBy || project.submitter_wallet || '').trim();
  const isOwner = ownerWallet && ownerWallet.toLowerCase() === callerWallet.toLowerCase();

  const callerUser = typeof deps.findUserByWallet === 'function' ? deps.findUserByWallet(callerWallet) : null;
  const envAdmins = (process.env.ADMIN_WALLETS || '').split(',').map((w) => w.trim().toLowerCase()).filter(Boolean);
  const configuredAdmins = (deps.adminWallets || []).map((w) => String(w).trim().toLowerCase());
  const isAdmin = (callerUser && callerUser.role === 'admin')
    || envAdmins.includes(callerWallet.toLowerCase())
    || configuredAdmins.includes(callerWallet.toLowerCase());

  if (!isOwner && !isAdmin) {
    return { statusCode: 403, body: { ok: false, error: 'Forbidden: only the project owner or an admin can delete this project.' } };
  }

  const deletedAt = new Date(deps.nowMs ?? Date.now()).toISOString();
  const archived = {
    ...project,
    status: 'archived',
    deletedAt
  };
  const saved = deps.persistProject(archived);

  return {
    statusCode: 200,
    body: {
      ok: true,
      message: 'Project archived (soft-deleted) successfully',
      project: saved
    }
  };
}
