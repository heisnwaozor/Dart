export const DEFAULT_VOTE_SWITCH_COOLDOWN_SECONDS = 45;

export function getVoteSwitchCooldownSeconds(env = process.env) {
  const raw = env?.VOTE_SWITCH_COOLDOWN_SECONDS;
  if (raw === undefined || raw === null || raw === '') {
    return DEFAULT_VOTE_SWITCH_COOLDOWN_SECONDS;
  }
  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || parsed < 0) {
    return DEFAULT_VOTE_SWITCH_COOLDOWN_SECONDS;
  }
  return Math.floor(parsed);
}

/**
 * Evaluates whether a voter is allowed to switch their vote to a different project.
 * First-time votes and re-votes for the same project are not throttled.
 */
export function evaluateVoteSwitchCooldown({
  existingVote,
  nextProjectId,
  nowMs = Date.now(),
  cooldownSeconds = getVoteSwitchCooldownSeconds()
}) {
  if (!existingVote || !existingVote.votedAt) {
    return { allowed: true, remainingSeconds: 0, cooldownSeconds };
  }
  if (existingVote.projectId === nextProjectId) {
    return { allowed: true, remainingSeconds: 0, cooldownSeconds };
  }
  if (cooldownSeconds <= 0) {
    return { allowed: true, remainingSeconds: 0, cooldownSeconds: 0 };
  }

  const lastVotedMs = Date.parse(existingVote.votedAt);
  if (Number.isNaN(lastVotedMs)) {
    return { allowed: true, remainingSeconds: 0, cooldownSeconds };
  }

  const elapsedMs = nowMs - lastVotedMs;
  const cooldownMs = cooldownSeconds * 1000;
  if (elapsedMs >= cooldownMs) {
    return { allowed: true, remainingSeconds: 0, cooldownSeconds };
  }

  const remainingMs = Math.max(0, cooldownMs - elapsedMs);
  const remainingSeconds = Math.ceil(remainingMs / 1000);
  const retryAfterAt = new Date(lastVotedMs + cooldownMs).toISOString();

  return {
    allowed: false,
    remainingSeconds,
    cooldownSeconds,
    retryAfterAt,
    message: `Please wait ${remainingSeconds} second${remainingSeconds === 1 ? '' : 's'} before switching your vote to another project.`
  };
}
