import crypto from 'node:crypto';

export const SEP53_PREFIX = 'Stellar Signed Message:\n';

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const ED25519_PUBLIC_KEY_VERSION_BYTE = 6 << 3; // 0x30 ('G')
const ED25519_SPKI_PREFIX = Buffer.from('302a300506032b6570032100', 'hex');

/**
 * Compute CRC16-XModem checksum used by Stellar StrKey (SEP-0023).
 */
export function crc16Xmodem(buffer) {
  let crc = 0x0000;
  for (let i = 0; i < buffer.length; i++) {
    crc ^= buffer[i] << 8;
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

function base32Encode(buffer) {
  let bits = 0;
  let value = 0;
  let output = '';
  for (const byte of buffer) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }
  return output;
}

function base32Decode(str) {
  const clean = str.toUpperCase().replace(/=+$/, '');
  let bits = 0;
  let value = 0;
  const bytes = [];
  for (let i = 0; i < clean.length; i++) {
    const idx = BASE32_ALPHABET.indexOf(clean[i]);
    if (idx === -1) {
      throw new Error(`Invalid Base32 character '${clean[i]}'`);
    }
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}

/**
 * Encode a raw 32-byte Ed25519 public key into a Stellar G... StrKey address.
 */
export function encodeStellarPublicKey(rawPublicKey) {
  const keyBuf = Buffer.isBuffer(rawPublicKey) ? rawPublicKey : Buffer.from(rawPublicKey);
  if (keyBuf.length !== 32) {
    throw new Error(`Expected 32-byte Ed25519 public key, got ${keyBuf.length} bytes`);
  }
  const payload = Buffer.concat([Buffer.from([ED25519_PUBLIC_KEY_VERSION_BYTE]), keyBuf]);
  const checksum = Buffer.alloc(2);
  checksum.writeUInt16LE(crc16Xmodem(payload), 0);
  return base32Encode(Buffer.concat([payload, checksum]));
}

/**
 * Decode and validate a Stellar G... StrKey public key into its raw 32-byte Ed25519 key.
 */
export function decodeStellarPublicKey(address) {
  if (typeof address !== 'string' || address.length !== 56 || !address.startsWith('G')) {
    throw new Error('Invalid Stellar public key format: must be a 56-character G... StrKey');
  }
  const decoded = base32Decode(address);
  if (decoded.length !== 35) {
    throw new Error(`Invalid decoded StrKey length: expected 35 bytes, got ${decoded.length}`);
  }
  const versionByte = decoded[0];
  if (versionByte !== ED25519_PUBLIC_KEY_VERSION_BYTE) {
    throw new Error(`Invalid StrKey version byte: expected 0x30, got 0x${versionByte.toString(16)}`);
  }
  const payload = decoded.subarray(0, 33);
  const expectedChecksum = decoded.readUInt16LE(33);
  const actualChecksum = crc16Xmodem(payload);
  if (expectedChecksum !== actualChecksum) {
    throw new Error('Invalid Stellar StrKey checksum');
  }
  return decoded.subarray(1, 33);
}

/**
 * Compute the canonical SEP-53 SHA-256 digest:
 * SHA-256("Stellar Signed Message:\n" || utf8(message))
 */
export function computeSep53Digest(message) {
  if (typeof message !== 'string') {
    throw new Error('Message must be a string');
  }
  const payload = Buffer.concat([
    Buffer.from(SEP53_PREFIX, 'utf8'),
    Buffer.from(message, 'utf8'),
  ]);
  return crypto.createHash('sha256').update(payload).digest();
}

/**
 * Parse a 64-byte Ed25519 signature encoded as hex (128 chars) or base64.
 */
export function decodeSignature(signature) {
  if (Buffer.isBuffer(signature)) {
    if (signature.length !== 64) {
      throw new Error(`Expected 64-byte signature, got ${signature.length} bytes`);
    }
    return signature;
  }
  if (typeof signature !== 'string' || signature.trim().length === 0) {
    throw new Error('Signature must be a non-empty hex or base64 string');
  }
  const trimmed = signature.trim();
  if (/^[0-9a-fA-F]{128}$/.test(trimmed)) {
    return Buffer.from(trimmed, 'hex');
  }
  if (/^[A-Za-z0-9+/]+={0,2}$/.test(trimmed)) {
    const buf = Buffer.from(trimmed, 'base64');
    if (buf.length === 64) {
      return buf;
    }
  }
  throw new Error('Invalid Ed25519 signature encoding: expected 64-byte hex or base64');
}

/**
 * Sign a message according to SEP-53 using a Node KeyObject (Ed25519 private key).
 */
export function signSep53Message(message, privateKey, encoding = 'hex') {
  const digest = computeSep53Digest(message);
  const sig = crypto.sign(null, digest, privateKey);
  return encoding === 'base64' ? sig.toString('base64') : sig.toString('hex');
}

/**
 * Verify a Stellar SEP-53 signed message against a G... public key.
 * Returns a structured verification result without throwing on malformed input.
 */
export function verifySep53Signature({ publicKey, message, signature }) {
  if (typeof message !== 'string' || message.length === 0) {
    return { valid: false, reason: 'Message must be a non-empty string' };
  }

  let rawPublicKey;
  try {
    rawPublicKey = decodeStellarPublicKey(publicKey);
  } catch (err) {
    return { valid: false, reason: err.message };
  }

  let signatureBuf;
  try {
    signatureBuf = decodeSignature(signature);
  } catch (err) {
    return { valid: false, reason: err.message };
  }

  const digest = computeSep53Digest(message);
  const keyObject = crypto.createPublicKey({
    key: Buffer.concat([ED25519_SPKI_PREFIX, rawPublicKey]),
    format: 'der',
    type: 'spki',
  });

  const valid = crypto.verify(null, digest, keyObject, signatureBuf);
  return {
    valid,
    reason: valid ? 'Valid SEP-53 Ed25519 signature' : 'Signature verification failed',
    digestHex: digest.toString('hex'),
  };
}
