import crypto from 'node:crypto';

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const STRKEY_ED25519_PUBLIC_KEY_VERSION = 6 << 3; // 'G' (0x30)
const SEP53_PREFIX = Buffer.from('Stellar Signed Message:\n', 'utf8');
const ED25519_SPKI_PREFIX = Buffer.from('302a300506032b6570032100', 'hex');

function crc16Xmodem(bytes) {
  let crc = 0x0000;
  for (let i = 0; i < bytes.length; i++) {
    crc ^= bytes[i] << 8;
    for (let bit = 0; bit < 8; bit++) {
      if ((crc & 0x8000) !== 0) {
        crc = ((crc << 1) ^ 0x1021) & 0xffff;
      } else {
        crc = (crc << 1) & 0xffff;
      }
    }
  }
  return crc;
}

/**
 * Encodes a raw 32-byte Ed25519 public key into a Stellar StrKey (G...) address.
 */
export function encodeStellarPublicKey(rawPublicKey) {
  const keyBytes = Buffer.from(rawPublicKey);
  if (keyBytes.length !== 32) {
    throw new Error('Ed25519 public key must be exactly 32 bytes');
  }
  const payload = Buffer.alloc(35);
  payload[0] = STRKEY_ED25519_PUBLIC_KEY_VERSION;
  keyBytes.copy(payload, 1);
  const crc = crc16Xmodem(payload.subarray(0, 33));
  payload[33] = crc & 0xff;
  payload[34] = (crc >> 8) & 0xff;

  let out = '';
  let bits = 0;
  let value = 0;
  for (let i = 0; i < payload.length; i++) {
    value = (value << 8) | payload[i];
    bits += 8;
    while (bits >= 5) {
      bits -= 5;
      out += BASE32_ALPHABET[(value >>> bits) & 0x1f];
    }
  }
  return out;
}

/**
 * Decodes and validates a Stellar StrKey (G...) public key into its raw 32-byte Ed25519 key.
 */
export function decodeStellarPublicKey(strkey) {
  if (typeof strkey !== 'string' || strkey.length !== 56 || !strkey.startsWith('G')) {
    return null;
  }
  let bits = 0;
  let value = 0;
  const out = [];
  for (let i = 0; i < strkey.length; i++) {
    const idx = BASE32_ALPHABET.indexOf(strkey[i]);
    if (idx === -1) return null;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      bits -= 8;
      out.push((value >>> bits) & 0xff);
    }
  }
  if (out.length !== 35 || out[0] !== STRKEY_ED25519_PUBLIC_KEY_VERSION) {
    return null;
  }
  const bytes = Buffer.from(out);
  const expectedCrc = crc16Xmodem(bytes.subarray(0, 33));
  const actualCrc = bytes[33] | (bytes[34] << 8);
  if (expectedCrc !== actualCrc) {
    return null;
  }
  return bytes.subarray(1, 33);
}

/**
 * Computes the SEP-53 message digest: SHA-256("Stellar Signed Message:\n" || UTF8(message)).
 */
export function hashSep53Message(message) {
  return crypto
    .createHash('sha256')
    .update(SEP53_PREFIX)
    .update(Buffer.from(String(message), 'utf8'))
    .digest();
}

/**
 * Signs a message with an Ed25519 KeyObject according to SEP-53 and returns a 128-char hex signature.
 */
export function signSep53Message(message, privateKey) {
  const digest = hashSep53Message(message);
  return crypto.sign(null, digest, privateKey).toString('hex');
}

/**
 * Verifies a SEP-53 Ed25519 vote signature against a Stellar G... public key.
 */
export function verifySep53VoteSignature({ signedMessage, signature, voterWallet }) {
  if (typeof signedMessage !== 'string' || signedMessage.trim().length === 0) {
    return { valid: false, reason: 'EMPTY_MESSAGE' };
  }
  if (typeof signature !== 'string' || !/^[0-9a-fA-F]{128}$/.test(signature)) {
    return { valid: false, reason: 'MALFORMED_SIGNATURE_HEX' };
  }
  const rawPubKey = decodeStellarPublicKey(voterWallet);
  if (!rawPubKey) {
    return { valid: false, reason: 'INVALID_PUBLIC_KEY' };
  }

  try {
    const spkiDer = Buffer.concat([ED25519_SPKI_PREFIX, rawPubKey]);
    const publicKey = crypto.createPublicKey({ key: spkiDer, format: 'der', type: 'spki' });
    const digest = hashSep53Message(signedMessage);
    const sigBuf = Buffer.from(signature, 'hex');
    const verified = crypto.verify(null, digest, publicKey, sigBuf);
    return verified
      ? { valid: true, reason: 'OK' }
      : { valid: false, reason: 'SIGNATURE_MISMATCH' };
  } catch {
    return { valid: false, reason: 'VERIFICATION_ERROR' };
  }
}

/**
 * Enforces the 1-vote-per-wallet invariant with idempotent re-votes and atomic vote-switching (upsert).
 */
export function createVoteLedger(initialProjects = []) {
  const projects = new Map();
  for (const p of initialProjects) {
    projects.set(p.id, {
      id: p.id,
      name: p.name,
      publicVotesCount: Number(p.publicVotesCount || 0)
    });
  }
  const votesByWallet = new Map();

  function castVerifiedVote(voteInput) {
    const { projectId, voterWallet, signedMessage, signature } = voteInput || {};
    if (!projectId || !projects.has(projectId)) {
      throw new Error(`Unknown projectId: ${projectId}`);
    }
    const verification = verifySep53VoteSignature({ signedMessage, signature, voterWallet });
    if (!verification.valid) {
      throw new Error(`Invalid SEP-53 signature: ${verification.reason}`);
    }

    const walletKey = voterWallet.trim().toLowerCase();
    const existing = votesByWallet.get(walletKey) || null;
    const targetProject = projects.get(projectId);

    let action = 'created';
    if (existing && existing.projectId === projectId) {
      action = 'unchanged';
    } else if (existing && existing.projectId !== projectId) {
      const prevProject = projects.get(existing.projectId);
      if (prevProject) {
        prevProject.publicVotesCount = Math.max(0, prevProject.publicVotesCount - 1);
      }
      targetProject.publicVotesCount += 1;
      action = 'switched';
    } else {
      targetProject.publicVotesCount += 1;
    }

    const record = {
      id: existing?.id || `vote_${votesByWallet.size + 1}`,
      projectId,
      projectName: targetProject.name,
      voterWallet,
      signedMessage,
      signature,
      scheme: 'sep53',
      votedAt: new Date().toISOString()
    };
    votesByWallet.set(walletKey, record);

    return { action, vote: record };
  }

  return {
    castVerifiedVote,
    getVoteByWallet: wallet => votesByWallet.get(String(wallet || '').trim().toLowerCase()) || null,
    getProjectCount: id => projects.get(id)?.publicVotesCount ?? 0,
    getAllVotes: () => Array.from(votesByWallet.values())
  };
}
