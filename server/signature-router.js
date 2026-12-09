import crypto from 'node:crypto';

const ED25519_SPKI_PREFIX = Buffer.from('302a300506032b6570032100', 'hex');
const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const BASE58_ALPHABET = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
const SEP53_PREFIX = 'Stellar Signed Message:\n';
const STELLAR_PUBKEY_VERSION_BYTE = 6 << 3; // 0x30

function crc16Xmodem(buffer) {
  let crc = 0x0000;
  for (let i = 0; i < buffer.length; i++) {
    crc ^= buffer[i] << 8;
    for (let bit = 0; bit < 8; bit++) {
      crc = (crc & 0x8000) !== 0 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
    }
  }
  return crc;
}

export function base58Encode(buffer) {
  const bytes = Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer);
  if (bytes.length === 0) return '';
  let digits = [0];
  for (const byte of bytes) {
    let carry = byte;
    for (let j = 0; j < digits.length; j++) {
      carry += digits[j] << 8;
      digits[j] = carry % 58;
      carry = (carry / 58) | 0;
    }
    while (carry > 0) {
      digits.push(carry % 58);
      carry = (carry / 58) | 0;
    }
  }
  let output = '';
  for (const byte of bytes) {
    if (byte === 0) output += BASE58_ALPHABET[0];
    else break;
  }
  for (let i = digits.length - 1; i >= 0; i--) {
    output += BASE58_ALPHABET[digits[i]];
  }
  return output;
}

export function base58Decode(str) {
  if (typeof str !== 'string' || str.length === 0) {
    throw new Error('Base58 input must be a non-empty string');
  }
  const bytes = [0];
  for (let i = 0; i < str.length; i++) {
    const val = BASE58_ALPHABET.indexOf(str[i]);
    if (val === -1) {
      throw new Error(`Invalid Base58 character '${str[i]}'`);
    }
    let carry = val;
    for (let j = 0; j < bytes.length; j++) {
      carry += bytes[j] * 58;
      bytes[j] = carry & 0xff;
      carry >>= 8;
    }
    while (carry > 0) {
      bytes.push(carry & 0xff);
      carry >>= 8;
    }
  }
  let leadingZeros = 0;
  for (let i = 0; i < str.length && str[i] === BASE58_ALPHABET[0]; i++) {
    leadingZeros++;
  }
  const out = Buffer.alloc(leadingZeros + bytes.length);
  for (let i = 0; i < bytes.length; i++) {
    out[leadingZeros + i] = bytes[bytes.length - 1 - i];
  }
  // Strip single synthetic zero if input wasn't all '1's and bytes only had leading 0
  if (bytes.length === 1 && bytes[0] === 0 && leadingZeros > 0) {
    return Buffer.alloc(leadingZeros);
  }
  return out;
}

function base32Encode(buffer) {
  let bits = 0;
  let value = 0;
  let out = '';
  for (const b of buffer) {
    value = (value << 8) | b;
    bits += 8;
    while (bits >= 5) {
      out += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  return out;
}

function base32Decode(str) {
  const clean = str.toUpperCase().replace(/=+$/, '');
  let bits = 0;
  let value = 0;
  const out = [];
  for (let i = 0; i < clean.length; i++) {
    const idx = BASE32_ALPHABET.indexOf(clean[i]);
    if (idx === -1) throw new Error(`Invalid Base32 character '${clean[i]}'`);
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

export function encodeStellarAddress(raw32) {
  const buf = Buffer.from(raw32);
  if (buf.length !== 32) throw new Error('Expected 32-byte Ed25519 key');
  const payload = Buffer.concat([Buffer.from([STELLAR_PUBKEY_VERSION_BYTE]), buf]);
  const chk = Buffer.alloc(2);
  chk.writeUInt16LE(crc16Xmodem(payload), 0);
  return base32Encode(Buffer.concat([payload, chk]));
}

export function decodeStellarAddress(address) {
  if (typeof address !== 'string' || address.length !== 56 || !address.startsWith('G')) {
    throw new Error('Invalid Stellar G... public key');
  }
  const decoded = base32Decode(address);
  if (decoded.length !== 35 || decoded[0] !== STELLAR_PUBKEY_VERSION_BYTE) {
    throw new Error('Invalid Stellar StrKey structure');
  }
  if (decoded.readUInt16LE(33) !== crc16Xmodem(decoded.subarray(0, 33))) {
    throw new Error('Invalid Stellar StrKey checksum');
  }
  return decoded.subarray(1, 33);
}

export function decodeSolanaAddress(address) {
  if (typeof address !== 'string' || address.length < 32 || address.length > 44) {
    throw new Error('Invalid Solana Base58 public key length');
  }
  const raw = base58Decode(address);
  if (raw.length !== 32) {
    throw new Error(`Invalid Solana public key: expected 32 bytes, got ${raw.length}`);
  }
  return raw;
}

function decodeEd25519Signature(signature) {
  if (Buffer.isBuffer(signature)) {
    if (signature.length !== 64) throw new Error('Signature buffer must be 64 bytes');
    return signature;
  }
  if (typeof signature !== 'string' || !signature.trim()) {
    throw new Error('Signature must be a non-empty string');
  }
  const trimmed = signature.trim();
  if (/^[0-9a-fA-F]{128}$/.test(trimmed)) {
    return Buffer.from(trimmed, 'hex');
  }
  // Try Base58 (standard Solana signature encoding, ~87-88 chars)
  if (/^[1-9A-HJ-NP-Za-km-z]{80,96}$/.test(trimmed)) {
    try {
      const b58 = base58Decode(trimmed);
      if (b58.length === 64) return b58;
    } catch {
      // fall through to base64
    }
  }
  if (/^[A-Za-z0-9+/]+={0,2}$/.test(trimmed)) {
    const b64 = Buffer.from(trimmed, 'base64');
    if (b64.length === 64) return b64;
  }
  throw new Error('Invalid 64-byte Ed25519 signature (expected hex, base58, or base64)');
}

function toEd25519KeyObject(raw32) {
  return crypto.createPublicKey({
    key: Buffer.concat([ED25519_SPKI_PREFIX, raw32]),
    format: 'der',
    type: 'spki',
  });
}

/**
 * Normalize voter account key for cross-chain 1-vote-per-account sybil enforcement.
 * Preserves case sensitivity for Solana Base58 addresses while uppercasing Stellar StrKeys.
 */
export function canonicalVoterKey(chain, address) {
  const normalizedChain = String(chain || 'stellar').trim().toLowerCase();
  const cleanAddr = String(address || '').trim();
  if (normalizedChain === 'stellar') {
    return `stellar:${cleanAddr.toUpperCase()}`;
  }
  if (normalizedChain === 'solana') {
    return `solana:${cleanAddr}`;
  }
  throw new Error(`Unsupported chain: ${chain}`);
}

/**
 * Chain- and scheme-aware cryptographic signature verification router.
 * Supports:
 *   - chain='stellar', scheme='sep53'
 *   - chain='solana',  scheme='solana-ed25519' | 'ed25519'
 */
export function verifyMultiChainSignature({ chain = 'stellar', scheme, publicKey, message, signature }) {
  const normalizedChain = String(chain).trim().toLowerCase();
  const resolvedScheme = String(
    scheme || (normalizedChain === 'solana' ? 'solana-ed25519' : 'sep53')
  )
    .trim()
    .toLowerCase();

  if (typeof message !== 'string' || message.length === 0) {
    return { valid: false, chain: normalizedChain, scheme: resolvedScheme, reason: 'Message must be non-empty' };
  }

  let sigBuf;
  try {
    sigBuf = decodeEd25519Signature(signature);
  } catch (err) {
    return { valid: false, chain: normalizedChain, scheme: resolvedScheme, reason: err.message };
  }

  if (normalizedChain === 'stellar' && resolvedScheme === 'sep53') {
    try {
      const rawKey = decodeStellarAddress(publicKey);
      const digest = crypto
        .createHash('sha256')
        .update(Buffer.concat([Buffer.from(SEP53_PREFIX, 'utf8'), Buffer.from(message, 'utf8')]))
        .digest();
      const valid = crypto.verify(null, digest, toEd25519KeyObject(rawKey), sigBuf);
      return {
        valid,
        chain: 'stellar',
        scheme: 'sep53',
        voterKey: canonicalVoterKey('stellar', publicKey),
        reason: valid ? 'Valid Stellar SEP-53 signature' : 'Stellar SEP-53 signature mismatch',
      };
    } catch (err) {
      return { valid: false, chain: 'stellar', scheme: 'sep53', reason: err.message };
    }
  }

  if (normalizedChain === 'solana' && (resolvedScheme === 'solana-ed25519' || resolvedScheme === 'ed25519')) {
    try {
      const rawKey = decodeSolanaAddress(publicKey);
      const msgBytes = Buffer.from(message, 'utf8');
      const valid = crypto.verify(null, msgBytes, toEd25519KeyObject(rawKey), sigBuf);
      return {
        valid,
        chain: 'solana',
        scheme: resolvedScheme,
        voterKey: canonicalVoterKey('solana', publicKey),
        reason: valid ? 'Valid Solana Ed25519 off-chain signature' : 'Solana Ed25519 signature mismatch',
      };
    } catch (err) {
      return { valid: false, chain: 'solana', scheme: resolvedScheme, reason: err.message };
    }
  }

  return {
    valid: false,
    chain: normalizedChain,
    scheme: resolvedScheme,
    reason: `Unsupported chain/scheme combination: ${normalizedChain}/${resolvedScheme}`,
  };
}
