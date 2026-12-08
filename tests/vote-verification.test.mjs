import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {
  encodeStellarPublicKey,
  decodeStellarPublicKey,
  signSep53Message,
  verifySep53VoteSignature,
  createVoteLedger
} from '../server/voteIntegrity.js';

function makeStellarKeypair() {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
  const spki = publicKey.export({ format: 'der', type: 'spki' });
  const rawPub = spki.subarray(spki.length - 32);
  const address = encodeStellarPublicKey(rawPub);
  return { address, publicKey, privateKey };
}

function buildVoteMessage(projectId, voterWallet) {
  return [
    'Stellar Signed Message: HackathonVote',
    'application: "Dart Voting"',
    `projectId: "${projectId}"`,
    `voter: "${voterWallet}"`
  ].join('\n');
}

test('SEP-53 verification accepts a valid Ed25519 signature for a Stellar G... public key', () => {
  const voter = makeStellarKeypair();
  const signedMessage = buildVoteMessage('proj_solaris', voter.address);
  const signature = signSep53Message(signedMessage, voter.privateKey);

  assert.ok(decodeStellarPublicKey(voter.address));
  const result = verifySep53VoteSignature({
    signedMessage,
    signature,
    voterWallet: voter.address
  });
  assert.equal(result.valid, true);
  assert.equal(result.reason, 'OK');
});

test('SEP-53 verification rejects tampered messages', () => {
  const voter = makeStellarKeypair();
  const originalMessage = buildVoteMessage('proj_solaris', voter.address);
  const tamperedMessage = buildVoteMessage('proj_superswap', voter.address);
  const signature = signSep53Message(originalMessage, voter.privateKey);

  const result = verifySep53VoteSignature({
    signedMessage: tamperedMessage,
    signature,
    voterWallet: voter.address
  });
  assert.equal(result.valid, false);
  assert.equal(result.reason, 'SIGNATURE_MISMATCH');
});

test('SEP-53 verification rejects signatures checked against a different public key', () => {
  const voterA = makeStellarKeypair();
  const voterB = makeStellarKeypair();
  const signedMessage = buildVoteMessage('proj_solaris', voterA.address);
  const signature = signSep53Message(signedMessage, voterA.privateKey);

  const result = verifySep53VoteSignature({
    signedMessage,
    signature,
    voterWallet: voterB.address
  });
  assert.equal(result.valid, false);
  assert.equal(result.reason, 'SIGNATURE_MISMATCH');
});

test('SEP-53 verification rejects malformed hex strings and invalid StrKey public keys', () => {
  const voter = makeStellarKeypair();
  const signedMessage = buildVoteMessage('proj_solaris', voter.address);

  // Odd length / short hex
  assert.equal(
    verifySep53VoteSignature({ signedMessage, signature: 'deadbeef', voterWallet: voter.address }).reason,
    'MALFORMED_SIGNATURE_HEX'
  );
  // Non-hex characters of length 128
  assert.equal(
    verifySep53VoteSignature({ signedMessage, signature: 'z'.repeat(128), voterWallet: voter.address }).reason,
    'MALFORMED_SIGNATURE_HEX'
  );
  // Bad checksum on Stellar G... address
  const badAddress = voter.address.slice(0, -1) + (voter.address.endsWith('A') ? 'B' : 'A');
  const signature = signSep53Message(signedMessage, voter.privateKey);
  assert.equal(
    verifySep53VoteSignature({ signedMessage, signature, voterWallet: badAddress }).reason,
    'INVALID_PUBLIC_KEY'
  );
  // Empty message
  assert.equal(
    verifySep53VoteSignature({ signedMessage: '   ', signature, voterWallet: voter.address }).reason,
    'EMPTY_MESSAGE'
  );
});

test('1-vote-per-wallet prevents duplicate count inflation when voting twice for the same project', () => {
  const ledger = createVoteLedger([
    { id: 'proj_solaris', name: 'Solaris MicroGrid', publicVotesCount: 10 },
    { id: 'proj_superswap', name: 'SuperSwap Soroban', publicVotesCount: 5 }
  ]);
  const voter = makeStellarKeypair();
  const msg1 = buildVoteMessage('proj_solaris', voter.address);
  const sig1 = signSep53Message(msg1, voter.privateKey);

  const first = ledger.castVerifiedVote({
    projectId: 'proj_solaris',
    voterWallet: voter.address,
    signedMessage: msg1,
    signature: sig1
  });
  assert.equal(first.action, 'created');
  assert.equal(ledger.getProjectCount('proj_solaris'), 11);
  assert.equal(ledger.getAllVotes().length, 1);

  // Re-voting for the same project is idempotent and does not increment count
  const second = ledger.castVerifiedVote({
    projectId: 'proj_solaris',
    voterWallet: voter.address,
    signedMessage: msg1,
    signature: sig1
  });
  assert.equal(second.action, 'unchanged');
  assert.equal(ledger.getProjectCount('proj_solaris'), 11);
  assert.equal(ledger.getAllVotes().length, 1);
});

test('1-vote-per-wallet upserts atomically when switching vote to a different project', () => {
  const ledger = createVoteLedger([
    { id: 'proj_solaris', name: 'Solaris MicroGrid', publicVotesCount: 10 },
    { id: 'proj_superswap', name: 'SuperSwap Soroban', publicVotesCount: 5 }
  ]);
  const voter = makeStellarKeypair();

  const msgA = buildVoteMessage('proj_solaris', voter.address);
  ledger.castVerifiedVote({
    projectId: 'proj_solaris',
    voterWallet: voter.address,
    signedMessage: msgA,
    signature: signSep53Message(msgA, voter.privateKey)
  });
  assert.equal(ledger.getProjectCount('proj_solaris'), 11);
  assert.equal(ledger.getProjectCount('proj_superswap'), 5);

  // Switch vote to proj_superswap
  const msgB = buildVoteMessage('proj_superswap', voter.address);
  const switched = ledger.castVerifiedVote({
    projectId: 'proj_superswap',
    voterWallet: voter.address,
    signedMessage: msgB,
    signature: signSep53Message(msgB, voter.privateKey)
  });
  assert.equal(switched.action, 'switched');
  assert.equal(ledger.getProjectCount('proj_solaris'), 10);
  assert.equal(ledger.getProjectCount('proj_superswap'), 6);
  assert.equal(ledger.getAllVotes().length, 1);
  assert.equal(ledger.getVoteByWallet(voter.address).projectId, 'proj_superswap');
});

test('1-vote-per-wallet rejects unverified votes and leaves tallies untouched', () => {
  const ledger = createVoteLedger([
    { id: 'proj_solaris', name: 'Solaris MicroGrid', publicVotesCount: 10 }
  ]);
  const voter = makeStellarKeypair();

  assert.throws(() => {
    ledger.castVerifiedVote({
      projectId: 'proj_solaris',
      voterWallet: voter.address,
      signedMessage: buildVoteMessage('proj_solaris', voter.address),
      signature: '00'.repeat(64)
    });
  }, /Invalid SEP-53 signature/);
  assert.equal(ledger.getProjectCount('proj_solaris'), 10);
  assert.equal(ledger.getAllVotes().length, 0);
});
