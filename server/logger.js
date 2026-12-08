import crypto from 'node:crypto';

const SENSITIVE_KEY_PATTERN = /(secret|token|password|authorization|api[_-]?key|cookie|otp|verification[_-]?code|devCode)/i;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Truncates Stellar wallets (G.../C...) to prefix + suffix so logs remain traceable without exposing full keys.
 */
export function sanitizeWallet(wallet) {
  if (typeof wallet !== 'string' || wallet.length < 12) return wallet || null;
  return `${wallet.slice(0, 6)}...${wallet.slice(-4)}`;
}

/**
 * Redacts sensitive fields (secrets, tokens, OTP codes, plaintext emails) recursively.
 */
export function sanitizeLogMeta(meta) {
  if (!meta || typeof meta !== 'object') return {};
  const clean = {};
  for (const [key, value] of Object.entries(meta)) {
    if (SENSITIVE_KEY_PATTERN.test(key)) {
      clean[key] = '[REDACTED]';
      continue;
    }
    if (key.toLowerCase().includes('email') && typeof value === 'string') {
      clean[key] = '[REDACTED_EMAIL]';
      continue;
    }
    if (key.toLowerCase().includes('wallet') && typeof value === 'string') {
      clean[key] = sanitizeWallet(value);
      continue;
    }
    if (typeof value === 'string' && EMAIL_PATTERN.test(value.trim())) {
      clean[key] = '[REDACTED_EMAIL]';
      continue;
    }
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      clean[key] = sanitizeLogMeta(value);
    } else {
      clean[key] = value;
    }
  }
  return clean;
}

export function createRequestId() {
  return crypto.randomUUID();
}

export function createStructuredLogger(sink = line => process.stdout.write(`${line}\n`)) {
  function emit(level, event, fields = {}) {
    const entry = {
      timestamp: new Date().toISOString(),
      level,
      event,
      ...sanitizeLogMeta(fields)
    };
    const serialized = JSON.stringify(entry);
    sink(serialized);
    return entry;
  }

  return {
    info: (event, fields) => emit('info', event, fields),
    warn: (event, fields) => emit('warn', event, fields),
    error: (event, fields) => emit('error', event, fields)
  };
}

export const logger = createStructuredLogger();
