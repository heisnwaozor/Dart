/**
 * Server-side UTC voting window enforcement.
 * Reads VOTING_START / VOTING_END (ISO-8601 UTC strings) from env or explicit config.
 */

export function getVotingWindowConfig(env = process.env) {
  return {
    votingStart: env.VOTING_START || env.DART_VOTING_START || null,
    votingEnd: env.VOTING_END || env.DART_VOTING_END || null,
  };
}

export function evaluateVotingWindow({
  now = new Date(),
  votingStart = null,
  votingEnd = null,
} = {}) {
  const nowMs = now instanceof Date ? now.getTime() : typeof now === 'number' ? now : Date.parse(String(now));
  const serverTimeUtc = new Date(nowMs).toISOString();

  const startMs = votingStart ? Date.parse(votingStart) : null;
  const endMs = votingEnd ? Date.parse(votingEnd) : null;

  if (votingStart && Number.isNaN(startMs)) {
    return {
      open: false,
      status: 'invalid_config',
      httpStatus: 500,
      message: 'Invalid VOTING_START timestamp configuration.',
      serverTimeUtc,
      votingStart,
      votingEnd,
    };
  }

  if (votingEnd && Number.isNaN(endMs)) {
    return {
      open: false,
      status: 'invalid_config',
      httpStatus: 500,
      message: 'Invalid VOTING_END timestamp configuration.',
      serverTimeUtc,
      votingStart,
      votingEnd,
    };
  }

  if (startMs !== null && endMs !== null && endMs <= startMs) {
    return {
      open: false,
      status: 'invalid_config',
      httpStatus: 500,
      message: 'Invalid voting window: VOTING_END must be after VOTING_START.',
      serverTimeUtc,
      votingStart,
      votingEnd,
    };
  }

  if (startMs !== null && nowMs < startMs) {
    return {
      open: false,
      status: 'not_started',
      httpStatus: 403,
      message: `Voting has not started yet. Voting opens at ${new Date(startMs).toISOString()}.`,
      serverTimeUtc,
      votingStart: new Date(startMs).toISOString(),
      votingEnd: endMs !== null ? new Date(endMs).toISOString() : null,
    };
  }

  if (endMs !== null && nowMs > endMs) {
    return {
      open: false,
      status: 'closed',
      httpStatus: 403,
      message: `Voting has already closed at ${new Date(endMs).toISOString()}.`,
      serverTimeUtc,
      votingStart: startMs !== null ? new Date(startMs).toISOString() : null,
      votingEnd: new Date(endMs).toISOString(),
    };
  }

  return {
    open: true,
    status: 'open',
    httpStatus: 200,
    message: 'Voting window is currently open.',
    serverTimeUtc,
    votingStart: startMs !== null ? new Date(startMs).toISOString() : null,
    votingEnd: endMs !== null ? new Date(endMs).toISOString() : null,
  };
}
