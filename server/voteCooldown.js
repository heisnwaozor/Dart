export const DEFAULT_VOTE_SWITCH_COOLDOWN_MS = Number(
  process.env.VOTE_SWITCH_COOLDOWN_MS || 30_000
);

export function checkVoteSwitchCooldown(
  existingVote,
  newProjectId,
  cooldownMs = DEFAULT_VOTE_SWITCH_COOLDOWN_MS,
  nowMs = Date.now()
) {
  if (!existingVote || !existingVote.votedAt) {
    return { allowed: true, retryAfterSeconds: 0 };
  }
  const votedAtMs = Date.parse(existingVote.votedAt);
  if (Number.isNaN(votedAtMs)) {
    return { allowed: true, retryAfterSeconds: 0 };
  }
  const elapsedMs = nowMs - votedAtMs;
  if (elapsedMs < cooldownMs) {
    const remainingMs = cooldownMs - elapsedMs;
    const retryAfterSeconds = Math.max(1, Math.ceil(remainingMs / 1000));
    return {
      allowed: false,
      retryAfterSeconds,
      sameProject: existingVote.projectId === newProjectId,
    };
  }
  return { allowed: true, retryAfterSeconds: 0 };
}
