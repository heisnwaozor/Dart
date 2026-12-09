import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {
  SEP53_PREFIX,
  computeSep53Digest,
  encodeStellarPublicKey,
  decodeStellarPublicKey,
  signSep53Message,
  verifySep53Signature,
} from '../server/sep53.js';

function createTestStellarKeypair() {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
  const spki = publicKey.export({ format: 'der', type: 'spki' });
  const rawPublicKey = spki.subarray(spki.length - 32);
  const address = encodeStellarPublicKey(rawPublicKey);
  return { address, rawPublicKey, privateKey };
}

test('SEP-53 prefix and SHA-256 digest match canonical specification', () => {
  assert.equal(SEP53_PREFIX, 'Stellar Signed Message:\n');
  const msg = 'Hello, Stellar!';
  const expected = crypto
    .createHash('sha256')
    .update(Buffer.from('Stellar Signed Message:\nHello, Stellar!', 'utf8'))
    .digest();
  assert.deepEqual(computeSep53Digest(msg), expected);
});

test('StrKey encode/decode round-trip and checksum validation', () => {
  const { address, rawPublicKey } = createTestStellarKeypair();
  assert.equal(address.length, 56);
  assert.ok(address.startsWith('G'));
  assert.deepEqual(decodeStellarPublicKey(address), rawPublicKey);

  // Flip last character to break CRC16 checksum
  const badChar = address.endsWith('A') ? 'B' : 'A';
  const corrupted = address.slice(0, -1) + badChar;
  assert.throws(() => decodeStellarPublicKey(corrupted), /checksum/i);
});

test('verifySep53Signature accepts valid hex and base64 signatures', () => {
  const { address, privateKey } = createTestStellarKeypair();
  const message = 'Stellar Signed Message: HackathonVote\nprojectId: "proj_1"\nvote: 1';

  const hexSig = signSep53Message(message, privateKey, 'hex');
  const resHex = verifySep53Signature({ publicKey: address, message, signature: hexSig });
  assert.equal(resHex.valid, true);
  assert.equal(resHex.digestHex, computeSep53Digest(message).toString('hex'));

  const b64Sig = signSep53Message(message, privateKey, 'base64');
  const resB64 = verifySep53Signature({ publicKey: address, message, signature: b64Sig });
  assert.equal(resB64.valid, true);
});

test('verifySep53Signature rejects tampered message, wrong key, and malformed inputs', () => {
  const kp1 = createTestStellarKeypair();
  const kp2 = createTestStellarKeypair();
  const message = 'vote:proj_1:nonce_abc';
  const sig = signSep53Message(message, kp1.privateKey, 'hex');

  // Tampered message
  assert.equal(
    verifySep53Signature({ publicKey: kp1.address, message: `${message}!`, signature: sig }).valid,
    false
  );

  // Wrong signer key
  assert.equal(
    verifySep53Signature({ publicKey: kp2.address, message, signature: sig }).valid,
    false
  );

  // Flipped byte in signature
  const badSig = (sig.startsWith('00') ? 'ff' : '00') + sig.slice(2);
  assert.equal(
    verifySep53Signature({ publicKey: kp1.address, message, signature: badSig }).valid,
    false
  );

  // Invalid StrKey (secret seed S... instead of G...)
  const secretLike = 'S' + kp1.address.slice(1);
  assert.equal(
    verifySep53Signature({ publicKey: secretLike, message, signature: sig }).valid,
    false
  );

  // Truncated signature & empty message
  assert.equal(
    verifySep53Signature({ publicKey: kp1.address, message, signature: 'deadbeef' }).valid,
    false
  );
  assert.equal(
    verifySep53Signature({ publicKey: kp1.address, message: '', signature: sig }).valid,
    false
  );
});
