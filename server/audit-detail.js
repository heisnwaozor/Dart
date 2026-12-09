import { getAllVotes } from './db.js';

const STELLAR_G_ADDRESS_RE = /^G[A-Z2-7]{55}$/;
const HEX_SIG_RE = /^[0-9a-fA-F]{64,256}$/;
const BASE64_SIG_RE = /^[A-Za-z0-9+/=]{40,256}$/;

/**
 * Server-side SEP-53 vote envelope structural & cryptographic format verification.
 * Validates scheme, Stellar G-address, signed message binding to projectId, and signature encoding.
 */
export function verifyVoteProofEnvelope(vote) {
  const checks = {
    hasSignedMessage: typeof vote.signedMessage === 'string' && vote.signedMessage.trim().length > 0,
    bindsProjectId:
      typeof vote.signedMessage === 'string' &&
      typeof vote.projectId === 'string' &&
      vote.signedMessage.includes(vote.projectId),
    validWalletFormat: typeof vote.voterWallet === 'string' && STELLAR_G_ADDRESS_RE.test(vote.voterWallet),
    validSignatureFormat:
      typeof vote.signature === 'string' &&
      (HEX_SIG_RE.test(vote.signature) || BASE64_SIG_RE.test(vote.signature)),
    supportedScheme: ['sep53', 'ed25519', 'stellar-sep53'].includes((vote.scheme || '').toLowerCase())
  };

  const verified = Object.values(checks).every(Boolean);
  return {
    verified,
    scheme: vote.scheme || 'unknown',
    checks
  };
}

/**
 * Fetches a single vote by voteId and attaches server-side verification status.
 */
export function getAuditVoteDetail(voteId) {
  if (!voteId || typeof voteId !== 'string') return null;
  const trimmed = voteId.trim();
  const vote = getAllVotes().find((v) => v.id === trimmed);
  if (!vote) return null;

  const verification = verifyVoteProofEnvelope(vote);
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
    votedAt: vote.votedAt,
    verified: verification.verified,
    verification
  };
}
