import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {
  base58Encode,
  base58Decode,
  encodeStellarAddress,
  canonicalVoterKey,
  verifyMultiChainSignature,
} from '../server/signature-router.js';

function genEd25519() {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
  const spki = publicKey.export({ format: 'der', type: 'spki' });
  const raw32 = spki.subarray(spki.length - 32);
  return { raw32, privateKey };
}

test('Base58 encode/decode round-trip preserves leading zero bytes', () => {
  const raw = Buffer.concat([Buffer.from([0, 0]), crypto.randomBytes(30)]);
  const encoded = base58Encode(raw);
  assert.ok(encoded.startsWith('11'));
  assert.deepEqual(base58Decode(encoded), raw);
});

test('verifyMultiChainSignature verifies Stellar SEP-53 proofs and rejects tampering', () => {
  const { raw32, privateKey } = genEd25519();
  const stellarAddr = encodeStellarAddress(raw32);
  const message = 'HackathonVote:proj_1:nonce_1';
  const digest = crypto
    .createHash('sha256')
    .update(Buffer.from(`Stellar Signed Message:\n${message}`, 'utf8'))
    .digest();
  const sigHex = crypto.sign(null, digest, privateKey).toString('hex');

  const ok = verifyMultiChainSignature({
    chain: 'stellar',
    scheme: 'sep53',
    publicKey: stellarAddr,
    message,
    signature: sigHex,
  });
  assert.equal(ok.valid, true);
  assert.equal(ok.voterKey, `stellar:${stellarAddr}`);

  const tampered = verifyMultiChainSignature({
    chain: 'stellar',
    scheme: 'sep53',
    publicKey: stellarAddr,
    message: `${message}_tampered`,
    signature: sigHex,
  });
  assert.equal(tampered.valid, false);
});

test('verifyMultiChainSignature verifies Solana Ed25519 off-chain messages (Base58, hex, base64)', () => {
  const { raw32, privateKey } = genEd25519();
  const solanaAddr = base58Encode(raw32);
  const message = 'Dart HackathonVote\nprojectId: proj_sol\nvote: 1';
  const sigBuf = crypto.sign(null, Buffer.from(message, 'utf8'), privateKey);

  for (const sig of [base58Encode(sigBuf), sigBuf.toString('hex'), sigBuf.toString('base64')]) {
    const res = verifyMultiChainSignature({
      chain: 'solana',
      scheme: 'solana-ed25519',
      publicKey: solanaAddr,
      message,
      signature: sig,
    });
    assert.equal(res.valid, true);
    assert.equal(res.voterKey, `solana:${solanaAddr}`);
  }

  // Wrong Solana key must fail
  const other = genEd25519();
  const wrongKeyRes = verifyMultiChainSignature({
    chain: 'solana',
    scheme: 'solana-ed25519',
    publicKey: base58Encode(other.raw32),
    message,
    signature: base58Encode(sigBuf),
  });
  assert.equal(wrongKeyRes.valid, false);
});

test('canonicalVoterKey enforces case-sensitive Solana and case-insensitive Stellar sybil keys', () => {
  const { raw32 } = genEd25519();
  const solAddr = base58Encode(raw32);
  assert.equal(canonicalVoterKey('solana', solAddr), `solana:${solAddr}`);
  assert.notEqual(canonicalVoterKey('solana', solAddr), canonicalVoterKey('solana', solAddr.toLowerCase()));

  const stlAddr = encodeStellarAddress(raw32);
  assert.equal(canonicalVoterKey('stellar', stlAddr.toLowerCase()), `stellar:${stlAddr}`);
});

test('verifyMultiChainSignature rejects unsupported chain/scheme pairs', () => {
  const res = verifyMultiChainSignature({
    chain: 'ethereum',
    scheme: 'eip191',
    publicKey: '0x1234',
    message: 'vote',
    signature: 'aa'.repeat(64),
  });
  assert.equal(res.valid, false);
  assert.match(res.reason, /Unsupported chain\/scheme/i);
});
