import test from 'node:test';
import assert from 'node:assert/strict';
import { checkVoteSwitchCooldown } from '../server/voteCooldown.js';

test('allows first-time vote with no existing vote', () => {
  const res = checkVoteSwitchCooldown(null, 'proj-1', 30_000, 1_000_000);
  assert.equal(res.allowed, true);
  assert.equal(res.retryAfterSeconds, 0);
});

test('blocks rapid vote switch within cooldown window with remaining seconds', () => {
  const existing = { projectId: 'proj-1', votedAt: new Date(1_000_000).toISOString() };
  const res = checkVoteSwitchCooldown(existing, 'proj-2', 30_000, 1_012_000);
  assert.equal(res.allowed, false);
  assert.equal(res.retryAfterSeconds, 18);
});

test('allows vote switch once cooldown window has elapsed', () => {
  const existing = { projectId: 'proj-1', votedAt: new Date(1_000_000).toISOString() };
  const res = checkVoteSwitchCooldown(existing, 'proj-2', 30_000, 1_031_000);
  assert.equal(res.allowed, true);
  assert.equal(res.retryAfterSeconds, 0);
});
