export const DEFAULT_HACKATHON_ID = 'hack_stellar_latam_2026';

export function normalizeHackathonId(hackathonId) {
  if (typeof hackathonId !== 'string' || !hackathonId.trim()) {
    return DEFAULT_HACKATHON_ID;
  }
  return hackathonId.trim();
}

export function validateHackathonInput(input) {
  if (!input || typeof input !== 'object') {
    throw new Error('Hackathon payload is required');
  }
  const name = String(input.name || '').trim();
  if (!name) {
    throw new Error('Hackathon name is required');
  }
  const id = String(
    input.id ||
      `hack_${name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_|_$/g, '')}_${Date.now().toString(36)}`
  ).trim();

  const votingOpensAt = input.votingOpensAt || input.voting_opens_at || null;
  const votingClosesAt = input.votingClosesAt || input.voting_closes_at || null;
  if (votingOpensAt && votingClosesAt) {
    const openMs = Date.parse(votingOpensAt);
    const closeMs = Date.parse(votingClosesAt);
    if (Number.isNaN(openMs) || Number.isNaN(closeMs) || closeMs <= openMs) {
      throw new Error('votingClosesAt must be a valid ISO timestamp after votingOpensAt');
    }
  }

  return {
    id,
    name,
    description: String(input.description || '').trim(),
    votingOpensAt,
    votingClosesAt,
    status: input.status === 'closed' || input.status === 'upcoming' ? input.status : 'active',
    createdAt: input.createdAt || new Date().toISOString(),
  };
}

export function isVotingWindowOpen(hackathon, nowMs = Date.now()) {
  if (!hackathon) return false;
  if (hackathon.status === 'closed') return false;
  const openRaw = hackathon.votingOpensAt ?? hackathon.voting_opens_at;
  const closeRaw = hackathon.votingClosesAt ?? hackathon.voting_closes_at;
  if (openRaw && nowMs < Date.parse(openRaw)) return false;
  if (closeRaw && nowMs > Date.parse(closeRaw)) return false;
  return true;
}

export function scopeProjectsByHackathon(projects, hackathonId) {
  const target = normalizeHackathonId(hackathonId);
  return projects.filter((p) => normalizeHackathonId(p.hackathonId ?? p.hackathon_id) === target);
}

export function scopeVotesByHackathon(votes, hackathonId) {
  const target = normalizeHackathonId(hackathonId);
  return votes.filter((v) => normalizeHackathonId(v.hackathonId ?? v.hackathon_id) === target);
}

/**
 * Compute an isolated ranked leaderboard for a single hackathon.
 */
export function computeHackathonLeaderboard(projects, votes, hackathonId) {
  const target = normalizeHackathonId(hackathonId);
  const scopedProjects = scopeProjectsByHackathon(projects, target);
  const scopedVotes = scopeVotesByHackathon(votes, target);

  const voteCounts = new Map();
  for (const v of scopedVotes) {
    const pid = v.projectId ?? v.project_id;
    voteCounts.set(pid, (voteCounts.get(pid) || 0) + Number(v.score ?? 1));
  }

  return scopedProjects
    .map((p) => ({
      ...p,
      hackathonId: target,
      scopedVotesCount: voteCounts.get(p.id) || 0,
    }))
    .sort((a, b) => b.scopedVotesCount - a.scopedVotesCount || a.name.localeCompare(b.name))
    .map((entry, idx) => ({ ...entry, rank: idx + 1 }));
}

/**
 * Pure state transition enforcing 1-vote-per-wallet per hackathon (isolated across concurrent events).
 */
export function applyScopedVote(state, voteInput) {
  const hackathonId = normalizeHackathonId(voteInput.hackathonId ?? voteInput.hackathon_id);
  const voterWallet = String(voteInput.voterWallet || '').trim();
  const projectId = String(voteInput.projectId || '').trim();

  if (!voterWallet || !projectId) {
    throw new Error('voterWallet and projectId are required');
  }

  const project = state.projects.find(
    (p) => p.id === projectId && normalizeHackathonId(p.hackathonId ?? p.hackathon_id) === hackathonId
  );
  if (!project) {
    throw new Error(`Project '${projectId}' does not belong to hackathon '${hackathonId}'`);
  }

  const normalizedWallet = voterWallet.toLowerCase();
  const existingIdx = state.votes.findIndex(
    (v) =>
      normalizeHackathonId(v.hackathonId ?? v.hackathon_id) === hackathonId &&
      String(v.voterWallet || '').trim().toLowerCase() === normalizedWallet
  );

  const nextVote = {
    ...voteInput,
    id: existingIdx >= 0 ? state.votes[existingIdx].id : voteInput.id || `vote_${Date.now()}`,
    hackathonId,
    projectId,
    voterWallet,
    score: Number(voteInput.score ?? 1),
  };

  const nextVotes = [...state.votes];
  if (existingIdx >= 0) {
    nextVotes[existingIdx] = nextVote;
  } else {
    nextVotes.push(nextVote);
  }

  return {
    projects: state.projects,
    votes: nextVotes,
    vote: nextVote,
    updatedExisting: existingIdx >= 0,
  };
}
