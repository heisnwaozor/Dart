/**
 * Canonical SEP-53 HackathonVote message builder and validator.
 * Matches PollarClientService.buildSep53Message in src/lib/pollar.ts.
 */
export const SEP53_DOMAIN_PREFIX = 'Stellar Signed Message:\n';
export const STELLAR_G_ADDRESS_RE = /^G[A-Z2-7]{55}$/;
export const HEX_SIGNATURE_RE = /^[0-9a-fA-F]{128}$/;

export function buildCanonicalSep53VoteMessage({
  hackathonName,
  projectId,
  projectName,
  voterWallet,
  timestamp,
  nonce,
}) {
  return [
    'Stellar Signed Message: HackathonVote',
    'application: "Dart Voting"',
    `hackathon: "${hackathonName}"`,
    `projectId: "${projectId}"`,
    `projectName: "${projectName}"`,
    'vote: 1',
    `voter: "${voterWallet}"`,
    `timestamp: ${timestamp}`,
    `nonce: "${nonce}"`,
  ].join('\n');
}

export function validateSep53VoteMessage(message, { expectedVoterWallet, maxSkewMs = 300_000, now = Date.now() } = {}) {
  const errors = [];
  if (typeof message !== 'string' || message.length === 0) {
    return { valid: false, errors: ['Message must be a non-empty string'] };
  }
  if (message.includes('\r\n')) {
    errors.push('Message must use Unix LF (\\n) newlines, not CRLF (\\r\\n)');
  }

  const lines = message.split('\n');
  if (lines.length !== 9) {
    errors.push(`Expected exactly 9 lines in canonical SEP-53 vote payload, got ${lines.length}`);
  }
  if (lines[0] !== 'Stellar Signed Message: HackathonVote') {
    errors.push('Line 1 must be "Stellar Signed Message: HackathonVote"');
  }
  if (lines[1] !== 'application: "Dart Voting"') {
    errors.push('Line 2 must be application: "Dart Voting"');
  }

  const voterMatch = lines[6]?.match(/^voter: "(G[A-Z2-7]{55})"$/);
  if (!voterMatch) {
    errors.push('Line 7 must declare a valid Stellar Ed25519 G-address voter');
  } else if (expectedVoterWallet && voterMatch[1] !== expectedVoterWallet) {
    errors.push(`Voter mismatch: expected ${expectedVoterWallet}, got ${voterMatch[1]}`);
  }

  const tsMatch = lines[7]?.match(/^timestamp: (\d+)$/);
  if (!tsMatch) {
    errors.push('Line 8 must declare a numeric Unix timestamp in milliseconds');
  } else {
    const ts = Number(tsMatch[1]);
    if (Math.abs(now - ts) > maxSkewMs) {
      errors.push(`Timestamp skew exceeds ${maxSkewMs}ms replay window`);
    }
  }

  const nonceMatch = lines[8]?.match(/^nonce: "([a-zA-Z0-9_-]{8,128})"$/);
  if (!nonceMatch) {
    errors.push('Line 9 must declare a valid nonce (8-128 alphanumeric/dash/underscore chars)');
  }

  return {
    valid: errors.length === 0,
    errors,
    parsed: voterMatch && tsMatch && nonceMatch
      ? { voterWallet: voterMatch[1], timestamp: Number(tsMatch[1]), nonce: nonceMatch[1] }
      : null,
  };
}
