const DEFAULT_LIMIT = 50;
const MAX_LIMIT = 200;

/**
 * Filter, sort (newest first), and paginate votes by optional projectId, voterWallet, limit, and offset.
 *
 * @param {Array<Record<string, any>>} votes
 * @param {{ projectId?: string|null, voterWallet?: string|null, limit?: string|number|null, offset?: string|number|null }} params
 */
export function filterAndPaginateVotes(votes = [], params = {}) {
  const projectId = params.projectId ? String(params.projectId).trim() : '';
  const voterWallet = params.voterWallet ? String(params.voterWallet).trim() : '';

  let limit = DEFAULT_LIMIT;
  if (params.limit !== undefined && params.limit !== null && params.limit !== '') {
    const parsed = Number.parseInt(String(params.limit), 10);
    if (Number.isFinite(parsed) && parsed > 0) {
      limit = Math.min(parsed, MAX_LIMIT);
    }
  }

  let offset = 0;
  if (params.offset !== undefined && params.offset !== null && params.offset !== '') {
    const parsed = Number.parseInt(String(params.offset), 10);
    if (Number.isFinite(parsed) && parsed >= 0) {
      offset = parsed;
    }
  }

  const filtered = votes.filter((vote) => {
    if (!vote) return false;
    if (projectId && String(vote.projectId || '') !== projectId) return false;
    if (voterWallet && String(vote.voterWallet || '').toLowerCase() !== voterWallet.toLowerCase()) return false;
    return true;
  });

  // Sort chronologically newest first
  filtered.sort((a, b) => {
    const tA = Date.parse(a.timestamp || a.createdAt || '') || 0;
    const tB = Date.parse(b.timestamp || b.createdAt || '') || 0;
    if (tB !== tA) return tB - tA;
    return String(b.id || '').localeCompare(String(a.id || ''));
  });

  const total = filtered.length;
  const items = filtered.slice(offset, offset + limit);

  return {
    votes: items,
    total,
    limit,
    offset,
    hasMore: offset + items.length < total
  };
}
