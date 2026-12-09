import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { getVotingWindowConfig, evaluateVotingWindow } from '../server/voting-window.js';

const START = '2026-12-10T00:00:00.000Z';
const END = '2026-12-15T23:59:59.000Z';

test('rejects votes before voting_start with HTTP 403', () => {
  const res = evaluateVotingWindow({
    now: new Date('2026-12-09T23:59:59.000Z'),
    votingStart: START,
    votingEnd: END,
  });
  assert.equal(res.open, false);
  assert.equal(res.status, 'not_started');
  assert.equal(res.httpStatus, 403);
  assert.match(res.message, /not started/i);
});

test('allows votes strictly inside [voting_start, voting_end]', () => {
  const res = evaluateVotingWindow({
    now: new Date('2026-12-12T12:00:00.000Z'),
    votingStart: START,
    votingEnd: END,
  });
  assert.equal(res.open, true);
  assert.equal(res.status, 'open');
  assert.equal(res.httpStatus, 200);
});

test('rejects votes after voting_end with HTTP 403', () => {
  const res = evaluateVotingWindow({
    now: new Date('2026-12-16T00:00:00.000Z'),
    votingStart: START,
    votingEnd: END,
  });
  assert.equal(res.open, false);
  assert.equal(res.status, 'closed');
  assert.equal(res.httpStatus, 403);
  assert.match(res.message, /already closed/i);
});

test('allows voting when no window env vars are configured and rejects inverted windows', () => {
  const openRes = evaluateVotingWindow(getVotingWindowConfig({}));
  assert.equal(openRes.open, true);
  assert.equal(openRes.status, 'open');

  const inverted = evaluateVotingWindow({
    now: new Date('2026-12-12T00:00:00.000Z'),
    votingStart: END,
    votingEnd: START,
  });
  assert.equal(inverted.open, false);
  assert.equal(inverted.status, 'invalid_config');
  assert.equal(inverted.httpStatus, 500);
});

test('server/api.js enforces evaluateVotingWindow inside POST /api/votes', () => {
  const apiSrc = fs.readFileSync(new URL('../server/api.js', import.meta.url), 'utf8');
  assert.match(apiSrc, /evaluateVotingWindow\(getVotingWindowConfig\(\)\)/);
  assert.match(apiSrc, /pathname === '\/api\/voting-window'/);
});
