import crypto from 'node:crypto';

export const AUDIT_EXPORT_SCHEMA_VERSION = '1.0.0';

export function canonicalizeVote(vote) {
  return {
    id: String(vote.id ?? ''),
    projectId: String(vote.projectId ?? vote.project_id ?? ''),
    projectName: String(vote.projectName ?? vote.project_name ?? ''),
    voterWallet: String(vote.voterWallet ?? vote.voter_wallet ?? ''),
    voterName: String(vote.voterName ?? vote.voter_name ?? ''),
    voterProvider: String(vote.voterProvider ?? vote.voter_provider ?? ''),
    score: Number(vote.score ?? 1),
    signedMessage: String(vote.signedMessage ?? vote.signed_message ?? ''),
    signature: String(vote.signature ?? ''),
    scheme: String(vote.scheme ?? 'sep53'),
    txHash: String(vote.txHash ?? vote.tx_hash ?? ''),
    votedAt: String(vote.votedAt ?? vote.voted_at ?? ''),
  };
}

export function hashVoteLeaf(vote) {
  const c = canonicalizeVote(vote);
  const payload = JSON.stringify([
    c.id,
    c.projectId,
    c.voterWallet,
    c.score,
    c.signedMessage,
    c.signature,
    c.scheme,
    c.txHash,
    c.votedAt,
  ]);
  return crypto.createHash('sha256').update(payload).digest('hex');
}

export function computeVotesMerkleRoot(votes) {
  const canonical = (votes || [])
    .map(canonicalizeVote)
    .sort((a, b) => (a.votedAt || '').localeCompare(b.votedAt || '') || a.id.localeCompare(b.id));

  if (canonical.length === 0) {
    return crypto.createHash('sha256').update('dart:empty-merkle-tree:v1').digest('hex');
  }

  let level = canonical.map(hashVoteLeaf);
  while (level.length > 1) {
    const next = [];
    for (let i = 0; i < level.length; i += 2) {
      const left = level[i];
      const right = level[i + 1] ?? left;
      next.push(crypto.createHash('sha256').update(`${left}:${right}`).digest('hex'));
    }
    level = next;
  }
  return level[0];
}

export function buildVerifiedVotesExport(votes, exportedAt = new Date().toISOString()) {
  const canonicalVotes = (votes || [])
    .map(canonicalizeVote)
    .sort((a, b) => (a.votedAt || '').localeCompare(b.votedAt || '') || a.id.localeCompare(b.id));

  const leaves = canonicalVotes.map((vote) => ({
    voteId: vote.id,
    leafHash: hashVoteLeaf(vote),
  }));

  return {
    schemaVersion: AUDIT_EXPORT_SCHEMA_VERSION,
    exportedAt,
    merkle: {
      algorithm: 'sha256',
      root: computeVotesMerkleRoot(canonicalVotes),
      leafCount: canonicalVotes.length,
    },
    totalVotes: canonicalVotes.length,
    leaves,
    votes: canonicalVotes,
  };
}

export function handleAuditExportRequest(res, getVotesFn) {
  const votes = getVotesFn();
  const payload = buildVerifiedVotesExport(votes);
  const dateStamp = payload.exportedAt.slice(0, 10);
  res.statusCode = 200;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="dart-verified-votes-${dateStamp}.json"`);
  res.setHeader('X-Audit-Schema-Version', AUDIT_EXPORT_SCHEMA_VERSION);
  res.setHeader('X-Merkle-Root', payload.merkle.root);
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.end(JSON.stringify(payload, null, 2));
  return payload;
}
