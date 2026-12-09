const EDITABLE_FIELDS = [
  'name',
  'tagline',
  'description',
  'category',
  'repoUrl',
  'demoUrl',
  'videoUrl',
  'logoUrl',
  'teamName',
  'teamMembers',
  'tags',
  'track'
];

/**
 * Extract caller Stellar wallet from Authorization Bearer/Wallet header or x-wallet-address header.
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
 * Validate and apply a PATCH /projects/:id update by the original submitter before the deadline.
 *
 * @param {string} id
 * @param {Record<string, any>} payload
 * @param {Record<string, string | string[] | undefined>} headers
 * @param {{ findProjectById: Function, persistProject: Function, deadlineIso?: string|null, nowMs?: number }} deps
 */
export function applyProjectUpdate(id, payload, headers, deps) {
  const callerWallet = extractCallerWallet(headers);
  if (!callerWallet) {
    return { statusCode: 401, body: { ok: false, error: 'Unauthorized: authentication required.' } };
  }

  const project = deps.findProjectById(id);
  if (!project) {
    return { statusCode: 404, body: { ok: false, error: `Project '${id}' not found` } };
  }

  const ownerWallet = String(project.submittedBy || project.submitter_wallet || '').trim();
  if (!ownerWallet || ownerWallet.toLowerCase() !== callerWallet.toLowerCase()) {
    return { statusCode: 403, body: { ok: false, error: 'Forbidden: only the original submitter can update this project.' } };
  }

  const deadlineIso = deps.deadlineIso ?? process.env.SUBMISSION_DEADLINE ?? process.env.VOTING_DEADLINE ?? null;
  if (deadlineIso) {
    const deadlineMs = Date.parse(deadlineIso);
    const nowMs = deps.nowMs ?? Date.now();
    if (Number.isFinite(deadlineMs) && nowMs > deadlineMs) {
      return {
        statusCode: 403,
        body: { ok: false, error: 'Project edits are closed after the submission/voting deadline.' }
      };
    }
  }

  const updates = {};
  for (const field of EDITABLE_FIELDS) {
    if (payload && Object.prototype.hasOwnProperty.call(payload, field) && payload[field] !== undefined) {
      updates[field] = typeof payload[field] === 'string' ? payload[field].trim() : payload[field];
    }
  }

  if (Object.keys(updates).length === 0) {
    return { statusCode: 400, body: { ok: false, error: 'No editable fields provided in update payload.' } };
  }

  const merged = {
    ...project,
    ...updates,
    updatedAt: new Date(deps.nowMs ?? Date.now()).toISOString()
  };

  const saved = deps.persistProject(merged);
  return { statusCode: 200, body: { ok: true, message: 'Project updated successfully', project: saved } };
}
