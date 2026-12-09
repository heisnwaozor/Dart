import test from 'node:test';
import assert from 'node:assert/strict';
import { extractAuthenticatedWallet, resolveCurrentUserVotes } from '../server/votes-me.js';

test('resolveCurrentUserVotes returns 401 when unauthenticated', () => {
  const res = resolveCurrentUserVotes({}, () => null, () => []);
  assert.equal(res.statusCode, 401);
  assert.equal(res.body.ok, false);
});

test('extractAuthenticatedWallet parses Bearer token and x-wallet-address header', () => {
  assert.equal(extractAuthenticatedWallet({ Authorization: 'Bearer GALPHA123' }), 'GALPHA123');
  assert.equal(extractAuthenticatedWallet({ 'x-wallet-address': 'GBETA456' }), 'GBETA456');
  assert.equal(extractAuthenticatedWallet({ Authorization: 'Basic foo' }), null);
});

test('resolveCurrentUserVotes returns authenticated user vote records', () => {
  const allVotes = [
    { id: 'v1', projectId: 'p1', voterWallet: 'GALPHA123' },
    { id: 'v2', projectId: 'p2', voterWallet: 'GOTHER999' }
  ];
  const res = resolveCurrentUserVotes(
    { authorization: 'Bearer galpha123' },
    () => allVotes[0],
    () => allVotes
  );
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.ok, true);
  assert.equal(res.body.vote.id, 'v1');
  assert.equal(res.body.votes.length, 1);
});
