/**
 * Extract authenticated Stellar wallet from Authorization Bearer token or x-wallet-address header.
 * Supports:
 *   - Authorization: Bearer <wallet>
 *   - Authorization: Wallet <wallet>
 *   - x-wallet-address: <wallet>
 *
 * @param {Record<string, string | string[] | undefined>} headers
 * @returns {string | null}
 */
export function extractAuthenticatedWallet(headers = {}) {
  const normalized = {};
  for (const [k, v] of Object.entries(headers || {})) {
    normalized[k.toLowerCase()] = Array.isArray(v) ? v[0] : v;
  }

  const authHeader = typeof normalized.authorization === 'string' ? normalized.authorization.trim() : '';
  if (authHeader) {
    const match = authHeader.match(/^(?:Bearer|Wallet)\s+(.+)$/i);
    if (match && match[1].trim()) {
      return match[1].trim();
    }
  }

  const walletHeader = typeof normalized['x-wallet-address'] === 'string'
    ? normalized['x-wallet-address'].trim()
    : '';
  if (walletHeader) {
    return walletHeader;
  }

  return null;
}

/**
 * Resolve the current authenticated user's votes.
 *
 * @param {Record<string, string | string[] | undefined>} headers
 * @param {(wallet: string) => any} lookupVoteByVoter
 * @param {() => Array<Record<string, any>>} listAllVotes
 * @returns {{ statusCode: number, body: Record<string, any> }}
 */
export function resolveCurrentUserVotes(headers, lookupVoteByVoter, listAllVotes) {
  const wallet = extractAuthenticatedWallet(headers);
  if (!wallet) {
    return {
      statusCode: 401,
      body: { ok: false, error: 'Unauthorized: valid authentication credentials required.' }
    };
  }

  const allVotes = typeof listAllVotes === 'function' ? listAllVotes() : [];
  const votes = allVotes.filter(
    (v) => v && String(v.voterWallet || '').toLowerCase() === wallet.toLowerCase()
  );
  const vote = votes[0] || (typeof lookupVoteByVoter === 'function' ? lookupVoteByVoter(wallet) : null) || null;

  return {
    statusCode: 200,
    body: {
      ok: true,
      wallet,
      vote,
      votes
    }
  };
}
