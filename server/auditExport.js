import crypto from 'node:crypto';

export const AUDIT_EXPORT_SCHEMA_VERSION = '1.0.0';

/**
 * Produces a canonical leaf hash for a vote record (deterministic across runs).
 */
export function hashVoteLeaf(vote) {
  const canonical = JSON.stringify({
    id: vote.id || '',
    projectId: vote.projectId || '',
    voterWallet: (vote.voterWallet || '').trim(),
    signedMessage: vote.signedMessage || '',
    signature: vote.signature || '',
    scheme: vote.scheme || 'sep53',
    votedAt: vote.votedAt || ''
  });
  return crypto.createHash('sha256').update(canonical, 'utf8').digest('hex');
}

/**
 * Computes a deterministic binary SHA-256 Merkle root over an array of verified votes.
 * Empty vote sets return the SHA-256 of an empty buffer prefixed with 0x.
 */
export function computeVotesMerkleRoot(votes) {
  if (!Array.isArray(votes) || votes.length === 0) {
    return `0x${crypto.createHash('sha256').update('').digest('hex')}`;
  }
  const sorted = [...votes].sort((a, b) => {
    const keyA = `${a.votedAt || ''}|${a.voterWallet || ''}|${a.id || ''}`;
    const keyB = `${b.votedAt || ''}|${b.voterWallet || ''}|${b.id || ''}`;
    return keyA.localeCompare(keyB);
  });

  let level = sorted.map(v => hashVoteLeaf(v));
  while (level.length > 1) {
    const next = [];
    for (let i = 0; i < level.length; i += 2) {
      const left = level[i];
      const right = level[i + 1] ?? left;
      const combined = crypto
        .createHash('sha256')
        .update(`${left}:${right}`, 'utf8')
        .digest('hex');
      next.push(combined);
    }
    level = next;
  }
  return `0x${level[0]}`;
}

/**
 * Builds the canonical JSON payload for GET /audit/export (and /api/audit/export).
 */
export function buildAuditExportPayload(votes, { exportedAt = new Date().toISOString() } = {}) {
  const normalizedVotes = Array.isArray(votes)
    ? [...votes].sort((a, b) => {
        const keyA = `${a.votedAt || ''}|${a.voterWallet || ''}|${a.id || ''}`;
        const keyB = `${b.votedAt || ''}|${b.voterWallet || ''}|${b.id || ''}`;
        return keyA.localeCompare(keyB);
      })
    : [];

  return {
    schemaVersion: AUDIT_EXPORT_SCHEMA_VERSION,
    exportedAt,
    merkleRoot: computeVotesMerkleRoot(normalizedVotes),
    hashAlgorithm: 'sha256',
    totalVotes: normalizedVotes.length,
    votes: normalizedVotes
  };
}

/**
 * Writes the canonical audit JSON export with Content-Disposition attachment headers.
 */
export function sendAuditExportResponse(res, votes, options = {}) {
  const payload = buildAuditExportPayload(votes, options);
  const timestamp = payload.exportedAt.replace(/[:.]/g, '-');
  const filename = `dart-verified-votes-${timestamp}.json`;

  res.statusCode = 200;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.setHeader('X-Audit-Schema-Version', payload.schemaVersion);
  res.setHeader('X-Audit-Merkle-Root', payload.merkleRoot);
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS, PUT, DELETE');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.end(JSON.stringify(payload, null, 2));
  return payload;
}
