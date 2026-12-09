import crypto from 'node:crypto';

const EMPTY_ROOT_SEED = 'dart:votes:empty:v1';

/**
 * Deterministically serialize a vote record into a canonical JSON string
 * with fixed key ordering so object key order never alters the leaf hash.
 */
export function canonicalizeVote(vote) {
  const canonical = {
    id: String(vote.id ?? ''),
    projectId: String(vote.projectId ?? vote.project_id ?? ''),
    voterWallet: String(vote.voterWallet ?? vote.voter_wallet ?? '').trim(),
    score: Number(vote.score ?? 1),
    signedMessage: String(vote.signedMessage ?? vote.signed_message ?? ''),
    signature: String(vote.signature ?? ''),
    votedAt: String(vote.votedAt ?? vote.voted_at ?? ''),
  };
  return JSON.stringify(canonical);
}

/**
 * Domain-separated SHA-256 leaf hash (0x00 || canonical_vote_bytes)
 * to prevent second-preimage attacks between leaves and internal nodes.
 */
export function hashVoteLeaf(vote) {
  const canonicalBytes = Buffer.from(canonicalizeVote(vote), 'utf8');
  return crypto
    .createHash('sha256')
    .update(Buffer.concat([Buffer.from([0x00]), canonicalBytes]))
    .digest('hex');
}

/**
 * Domain-separated SHA-256 internal node hash (0x01 || left || right).
 */
export function hashMerklePair(leftHex, rightHex) {
  const left = Buffer.from(leftHex, 'hex');
  const right = Buffer.from(rightHex, 'hex');
  return crypto
    .createHash('sha256')
    .update(Buffer.concat([Buffer.from([0x01]), left, right]))
    .digest('hex');
}

/**
 * Deterministically sort votes and build a binary SHA-256 Merkle tree.
 */
export function buildVoteMerkleTree(votes = []) {
  const sorted = [...votes].sort((a, b) => {
    const idCmp = String(a.id ?? '').localeCompare(String(b.id ?? ''));
    if (idCmp !== 0) return idCmp;
    const walletCmp = String(a.voterWallet ?? a.voter_wallet ?? '').localeCompare(
      String(b.voterWallet ?? b.voter_wallet ?? '')
    );
    if (walletCmp !== 0) return walletCmp;
    return String(a.projectId ?? a.project_id ?? '').localeCompare(
      String(b.projectId ?? b.project_id ?? '')
    );
  });

  if (sorted.length === 0) {
    const emptyRoot = crypto.createHash('sha256').update(EMPTY_ROOT_SEED).digest('hex');
    return {
      root: emptyRoot,
      leafCount: 0,
      leaves: [],
      levels: [[emptyRoot]],
      algorithm: 'sha256',
    };
  }

  const leaves = sorted.map((vote) => ({
    voteId: String(vote.id ?? ''),
    voterWallet: String(vote.voterWallet ?? vote.voter_wallet ?? '').trim(),
    hash: hashVoteLeaf(vote),
  }));

  const levels = [leaves.map((l) => l.hash)];
  let current = levels[0];

  while (current.length > 1) {
    const next = [];
    for (let i = 0; i < current.length; i += 2) {
      const left = current[i];
      const right = i + 1 < current.length ? current[i + 1] : current[i];
      next.push(hashMerklePair(left, right));
    }
    levels.push(next);
    current = next;
  }

  return {
    root: current[0],
    leafCount: leaves.length,
    leaves,
    levels,
    algorithm: 'sha256',
  };
}

/**
 * Generate a Merkle inclusion proof for a specific voteId.
 */
export function getMerkleProof(tree, voteId) {
  const idx = tree.leaves.findIndex((l) => l.voteId === String(voteId));
  if (idx === -1) {
    return null;
  }

  const proof = [];
  let cursor = idx;
  for (let levelIdx = 0; levelIdx < tree.levels.length - 1; levelIdx++) {
    const level = tree.levels[levelIdx];
    const isRight = cursor % 2 === 1;
    const siblingIdx = isRight ? cursor - 1 : cursor + 1;
    const siblingHash = siblingIdx < level.length ? level[siblingIdx] : level[cursor];
    proof.push({
      position: isRight ? 'left' : 'right',
      hash: siblingHash,
    });
    cursor = Math.floor(cursor / 2);
  }

  return {
    voteId: tree.leaves[idx].voteId,
    leafHash: tree.leaves[idx].hash,
    leafIndex: idx,
    root: tree.root,
    proof,
  };
}

/**
 * Verify a Merkle inclusion proof against an expected root.
 */
export function verifyMerkleProof({ leafHash, proof, root }) {
  if (!leafHash || !root || !Array.isArray(proof)) {
    return false;
  }
  let computed = leafHash;
  for (const step of proof) {
    if (step.position === 'left') {
      computed = hashMerklePair(step.hash, computed);
    } else if (step.position === 'right') {
      computed = hashMerklePair(computed, step.hash);
    } else {
      return false;
    }
  }
  return computed === root;
}
