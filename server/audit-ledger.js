import { getAllVotes } from './db.js';

/**
 * Formats a persisted vote row into a public audit proof record.
 */
export function toAuditProofRecord(vote) {
  return {
    id: vote.id,
    projectId: vote.projectId,
    projectName: vote.projectName,
    voter: {
      name: vote.voterName,
      wallet: vote.voterWallet,
      avatar: vote.voterAvatar || null,
      provider: vote.voterProvider
    },
    score: vote.score,
    signedMessage: vote.signedMessage,
    signature: vote.signature,
    scheme: vote.scheme,
    txHash: vote.txHash,
    votedAt: vote.votedAt
  };
}

/**
 * Queries chronological vote proof records with optional filters:
 * - project: matches projectId or case-insensitive substring of projectName
 * - voter: matches case-insensitive substring of voterWallet or voterName
 * - signature: matches case-insensitive substring of signature or txHash
 * - order: 'asc' | 'desc' (default 'desc', chronological newest first)
 */
export function queryAuditLedger(filters = {}) {
  const projectFilter = (filters.project || '').trim().toLowerCase();
  const voterFilter = (filters.voter || '').trim().toLowerCase();
  const sigFilter = (filters.signature || '').trim().toLowerCase();
  const order = (filters.order || 'desc').toLowerCase() === 'asc' ? 'asc' : 'desc';

  let records = getAllVotes().map(toAuditProofRecord);

  if (projectFilter) {
    records = records.filter(
      (r) =>
        r.projectId.toLowerCase() === projectFilter ||
        r.projectName.toLowerCase().includes(projectFilter)
    );
  }

  if (voterFilter) {
    records = records.filter(
      (r) =>
        r.voter.wallet.toLowerCase().includes(voterFilter) ||
        r.voter.name.toLowerCase().includes(voterFilter)
    );
  }

  if (sigFilter) {
    records = records.filter(
      (r) =>
        r.signature.toLowerCase().includes(sigFilter) ||
        r.txHash.toLowerCase().includes(sigFilter)
    );
  }

  records.sort((a, b) => {
    const cmp = new Date(a.votedAt).getTime() - new Date(b.votedAt).getTime();
    return order === 'asc' ? cmp : -cmp;
  });

  return records;
}
