import crypto from 'node:crypto';

function sha256Hex(input) {
  return crypto.createHash('sha256').update(input).digest('hex');
}

export function canonicalVoteLeaf(vote) {
  const payload = {
    id: vote.id || '',
    projectId: vote.projectId || vote.project_id || '',
    voterWallet: vote.voterWallet || vote.voter_wallet || '',
    signature: vote.signature || '',
    votedAt: vote.votedAt || vote.voted_at || '',
  };
  return sha256Hex(JSON.stringify(payload));
}

export function computeMerkleRoot(votes) {
  if (!Array.isArray(votes) || votes.length === 0) {
    return sha256Hex('EMPTY_VOTE_SET');
  }
  const sorted = [...votes].sort((a, b) =>
    String(a.voterWallet || a.voter_wallet || '').localeCompare(
      String(b.voterWallet || b.voter_wallet || '')
    )
  );
  let level = sorted.map(canonicalVoteLeaf);
  while (level.length > 1) {
    const next = [];
    for (let i = 0; i < level.length; i += 2) {
      const left = level[i];
      const right = level[i + 1] ?? left;
      next.push(sha256Hex(`${left}:${right}`));
    }
    level = next;
  }
  return level[0];
}

export function createMerkleSnapshot(votes, timestamp = new Date().toISOString()) {
  return {
    timestamp,
    date: timestamp.slice(0, 10),
    voteCount: Array.isArray(votes) ? votes.length : 0,
    merkleRoot: computeMerkleRoot(votes),
  };
}

export function verifyMerkleSnapshot(snapshot, votes) {
  if (!snapshot || typeof snapshot.merkleRoot !== 'string') {
    return { valid: false, reason: 'Invalid snapshot object' };
  }
  const expectedRoot = computeMerkleRoot(votes);
  const valid =
    snapshot.merkleRoot === expectedRoot &&
    snapshot.voteCount === (Array.isArray(votes) ? votes.length : 0);
  return {
    valid,
    expectedRoot,
    recordedRoot: snapshot.merkleRoot,
  };
}
