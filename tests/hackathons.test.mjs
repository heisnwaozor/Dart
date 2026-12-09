import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  DEFAULT_HACKATHON_ID,
  validateHackathonInput,
  isVotingWindowOpen,
  computeHackathonLeaderboard,
  applyScopedVote,
} from '../server/hackathon-logic.js';

const PROJECTS = [
  { id: 'p_a1', hackathonId: 'hack_alpha', name: 'Alpha One' },
  { id: 'p_a2', hackathonId: 'hack_alpha', name: 'Alpha Two' },
  { id: 'p_b1', hackathonId: 'hack_beta', name: 'Beta One' },
  { id: 'p_b2', hackathonId: 'hack_beta', name: 'Beta Two' },
];

test('same wallet can vote concurrently in two hackathons with isolated leaderboards', () => {
  const wallet = 'GDQ3Z7X2B5V9K8M1N0P4Q3R2S1T0U9V8W7X6Y5Z4A3B2C1D0E9F8A7B6';
  let state = { projects: PROJECTS, votes: [] };

  // Cast vote in hack_alpha
  state = applyScopedVote(state, { hackathonId: 'hack_alpha', projectId: 'p_a1', voterWallet: wallet });
  assert.equal(state.votes.length, 1);

  // Cast vote in hack_beta using the SAME wallet — must NOT overwrite hack_alpha vote
  state = applyScopedVote(state, { hackathonId: 'hack_beta', projectId: 'p_b2', voterWallet: wallet });
  assert.equal(state.votes.length, 2);

  // Switch vote inside hack_alpha from p_a1 to p_a2 — hack_beta must remain unaffected
  const switched = applyScopedVote(state, { hackathonId: 'hack_alpha', projectId: 'p_a2', voterWallet: wallet });
  assert.equal(switched.updatedExisting, true);
  assert.equal(switched.votes.length, 2);

  const alphaBoard = computeHackathonLeaderboard(switched.projects, switched.votes, 'hack_alpha');
  const betaBoard = computeHackathonLeaderboard(switched.projects, switched.votes, 'hack_beta');

  assert.equal(alphaBoard[0].id, 'p_a2');
  assert.equal(alphaBoard[0].scopedVotesCount, 1);
  assert.equal(alphaBoard[1].id, 'p_a1');
  assert.equal(alphaBoard[1].scopedVotesCount, 0);

  assert.equal(betaBoard[0].id, 'p_b2');
  assert.equal(betaBoard[0].scopedVotesCount, 1);
  assert.equal(betaBoard[1].id, 'p_b1');
  assert.equal(betaBoard[1].scopedVotesCount, 0);
});

test('applyScopedVote rejects voting for a project outside the target hackathon', () => {
  assert.throws(
    () =>
      applyScopedVote(
        { projects: PROJECTS, votes: [] },
        { hackathonId: 'hack_alpha', projectId: 'p_b1', voterWallet: 'GDQ3Z...' }
      ),
    /does not belong to hackathon/i
  );
});

test('validateHackathonInput and isVotingWindowOpen enforce per-hackathon windows', () => {
  const h = validateHackathonInput({
    id: 'hack_summer',
    name: 'Summer Stellar Sprint',
    votingOpensAt: '2026-06-01T00:00:00.000Z',
    votingClosesAt: '2026-06-10T00:00:00.000Z',
  });
  assert.equal(h.status, 'active');
  assert.equal(isVotingWindowOpen(h, Date.parse('2026-05-31T23:59:59.000Z')), false);
  assert.equal(isVotingWindowOpen(h, Date.parse('2026-06-05T12:00:00.000Z')), true);
  assert.equal(isVotingWindowOpen(h, Date.parse('2026-06-11T00:00:00.000Z')), false);

  assert.throws(
    () =>
      validateHackathonInput({
        name: 'Broken Window',
        votingOpensAt: '2026-06-10T00:00:00.000Z',
        votingClosesAt: '2026-06-01T00:00:00.000Z',
      }),
    /after votingOpensAt/i
  );
});

test('server/db.js schema defines hackathons table and per-hackathon unique vote constraint', () => {
  const dbSrc = fs.readFileSync(new URL('../server/db.js', import.meta.url), 'utf8');
  assert.match(dbSrc, /CREATE TABLE IF NOT EXISTS hackathons/);
  assert.match(dbSrc, /UNIQUE\(hackathon_id,\s*voter_wallet\)/);
  assert.match(dbSrc, /ON CONFLICT\(hackathon_id,\s*voter_wallet\)/);
  assert.equal(DEFAULT_HACKATHON_ID, 'hack_stellar_latam_2026');
});
