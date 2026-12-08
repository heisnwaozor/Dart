import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_VOTE_SWITCH_COOLDOWN_SECONDS,
  getVoteSwitchCooldownSeconds,
  evaluateVoteSwitchCooldown
} from '../server/voteCooldown.js';

test('getVoteSwitchCooldownSeconds parses valid env overrides and falls back safely', () => {
  assert.equal(getVoteSwitchCooldownSeconds({}), DEFAULT_VOTE_SWITCH_COOLDOWN_SECONDS);
  assert.equal(getVoteSwitchCooldownSeconds({ VOTE_SWITCH_COOLDOWN_SECONDS: '60' }), 60);
  assert.equal(getVoteSwitchCooldownSeconds({ VOTE_SWITCH_COOLDOWN_SECONDS: '0' }), 0);
  assert.equal(
    getVoteSwitchCooldownSeconds({ VOTE_SWITCH_COOLDOWN_SECONDS: '-10' }),
    DEFAULT_VOTE_SWITCH_COOLDOWN_SECONDS
  );
  assert.equal(
    getVoteSwitchCooldownSeconds({ VOTE_SWITCH_COOLDOWN_SECONDS: 'invalid' }),
    DEFAULT_VOTE_SWITCH_COOLDOWN_SECONDS
  );
});

test('evaluateVoteSwitchCooldown allows first-time votes and same-project re-votes', () => {
  const now = Date.parse('2026-12-08T18:00:10.000Z');
  const first = evaluateVoteSwitchCooldown({
    existingVote: null,
    nextProjectId: 'proj_solaris',
    nowMs: now,
    cooldownSeconds: 45
  });
  assert.equal(first.allowed, true);
  assert.equal(first.remainingSeconds, 0);

  const sameProject = evaluateVoteSwitchCooldown({
    existingVote: {
      projectId: 'proj_solaris',
      votedAt: '2026-12-08T18:00:05.000Z'
    },
    nextProjectId: 'proj_solaris',
    nowMs: now,
    cooldownSeconds: 45
  });
  assert.equal(sameProject.allowed, true);
  assert.equal(sameProject.remainingSeconds, 0);
});

test('evaluateVoteSwitchCooldown blocks rapid vote switches with accurate remainingSeconds countdown', () => {
  const votedAt = '2026-12-08T18:00:00.000Z';
  const now = Date.parse('2026-12-08T18:00:12.200Z');
  const result = evaluateVoteSwitchCooldown({
    existingVote: { projectId: 'proj_solaris', votedAt },
    nextProjectId: 'proj_superswap',
    nowMs: now,
    cooldownSeconds: 45
  });

  assert.equal(result.allowed, false);
  assert.equal(result.remainingSeconds, 33);
  assert.equal(result.retryAfterAt, '2026-12-08T18:00:45.000Z');
  assert.match(result.message, /Please wait 33 seconds before switching your vote/);
});

test('evaluateVoteSwitchCooldown allows switching once cooldown window has elapsed', () => {
  const votedAt = '2026-12-08T18:00:00.000Z';
  const exactBoundary = Date.parse('2026-12-08T18:00:45.000Z');
  const result = evaluateVoteSwitchCooldown({
    existingVote: { projectId: 'proj_solaris', votedAt },
    nextProjectId: 'proj_superswap',
    nowMs: exactBoundary,
    cooldownSeconds: 45
  });

  assert.equal(result.allowed, true);
  assert.equal(result.remainingSeconds, 0);
});

test('evaluateVoteSwitchCooldown uses singular grammar when 1 second remains', () => {
  const votedAt = '2026-12-08T18:00:00.000Z';
  const oneSecLeft = Date.parse('2026-12-08T18:00:44.500Z');
  const result = evaluateVoteSwitchCooldown({
    existingVote: { projectId: 'proj_solaris', votedAt },
    nextProjectId: 'proj_superswap',
    nowMs: oneSecLeft,
    cooldownSeconds: 45
  });

  assert.equal(result.allowed, false);
  assert.equal(result.remainingSeconds, 1);
  assert.match(result.message, /Please wait 1 second before switching your vote/);
});
