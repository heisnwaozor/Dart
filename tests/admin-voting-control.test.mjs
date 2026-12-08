import test from 'node:test';
import assert from 'node:assert/strict';
import { isAuthorizedAdmin, createVotingWindowStore } from '../server/votingControl.js';

test('isAuthorizedAdmin rejects missing, wrong, or unconfigured admin secrets', () => {
  const env = { ADMIN_API_SECRET: 'dart-organizer-secret-999' };
  assert.equal(isAuthorizedAdmin({ headers: {} }, env), false);
  assert.equal(isAuthorizedAdmin({ headers: { authorization: 'Bearer wrong-secret' } }, env), false);
  assert.equal(isAuthorizedAdmin({ headers: { 'x-admin-secret': 'short' } }, env), false);
  assert.equal(isAuthorizedAdmin({ headers: { 'x-admin-secret': 'dart-organizer-secret-999' } }, {}), false);
});

test('isAuthorizedAdmin accepts valid Bearer token or x-admin-secret header', () => {
  const env = { ADMIN_API_SECRET: 'dart-organizer-secret-999' };
  assert.equal(
    isAuthorizedAdmin({ headers: { authorization: 'Bearer dart-organizer-secret-999' } }, env),
    true
  );
  assert.equal(
    isAuthorizedAdmin({ headers: { 'x-admin-secret': 'dart-organizer-secret-999' } }, env),
    true
  );
});

test('createVotingWindowStore closes and reopens voting cleanly with reason metadata', () => {
  const store = createVotingWindowStore();
  assert.equal(store.getStatus().isOpen, true);

  const closed = store.setStatus({
    isOpen: false,
    reason: 'Judging period started early',
    updatedAt: '2026-12-08T19:00:00.000Z'
  });
  assert.equal(closed.isOpen, false);
  assert.equal(closed.reason, 'Judging period started early');
  assert.equal(closed.updatedAt, '2026-12-08T19:00:00.000Z');

  const reopened = store.setStatus({ isOpen: true, reason: null });
  assert.equal(reopened.isOpen, true);
  assert.equal(reopened.reason, null);

  assert.throws(() => store.setStatus({ isOpen: 'yes' }), /boolean/);
});
