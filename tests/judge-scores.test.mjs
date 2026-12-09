import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  isWalletInAllowlist,
  isUserJudgeRole,
  validateRubricScores,
  computeCombinedRankings,
} from '../server/judge-logic.js';

const ROOT = path.resolve(import.meta.dirname, '..');

test('validateRubricScores normalizes valid 0..10 rubric criteria and computes totalScore', () => {
  const res = validateRubricScores({ technicalDepth: 9.5, ux: 8.25, innovation: 9, impact: 8.75 });
  assert.equal(res.technicalDepth, 9.5);
  assert.equal(res.ux, 8.25);
  assert.equal(res.totalScore, 35.5);
});

test('validateRubricScores rejects out-of-range or non-numeric rubric scores', () => {
  assert.throws(() => validateRubricScores({ technicalDepth: 11, ux: 8, innovation: 8, impact: 8 }));
  assert.throws(() => validateRubricScores({ technicalDepth: -1, ux: 8, innovation: 8, impact: 8 }));
  assert.throws(() => validateRubricScores({ technicalDepth: 'bad', ux: 8, innovation: 8, impact: 8 }));
});

test('Judge authorization separates judge/admin roles and allowlisted wallets from public voters', () => {
  assert.equal(isUserJudgeRole({ role: 'judge' }), true);
  assert.equal(isUserJudgeRole({ role: 'admin' }), true);
  assert.equal(isUserJudgeRole({ role: 'voter' }), false);
  assert.equal(isUserJudgeRole({ role: 'builder' }), false);
  assert.equal(isUserJudgeRole(null), false);

  const judgeWallet = 'GJDG1111111111111111111111111111111111111111111111111111';
  const voterWallet = 'GVTR2222222222222222222222222222222222222222222222222222';
  assert.equal(isWalletInAllowlist(judgeWallet, `${judgeWallet},GOTHER`), true);
  assert.equal(isWalletInAllowlist(voterWallet, `${judgeWallet},GOTHER`), false);
});

test('computeCombinedRankings keeps judge scores separate from public votes and applies weights', () => {
  const projects = [
    { id: 'p1', name: 'Alpha', category: 'DeFi' },
    { id: 'p2', name: 'Beta', category: 'Infra' },
  ];
  const votes = [
    { projectId: 'p2', score: 1 },
    { projectId: 'p2', score: 1 },
    { projectId: 'p1', score: 1 },
  ];
  const judgeScores = [
    { projectId: 'p1', totalScore: 38 },
    { projectId: 'p2', totalScore: 20 },
  ];

  const { weights, rankings } = computeCombinedRankings(projects, votes, judgeScores, {
    judgeWeight: 0.7,
    publicWeight: 0.3,
  });
  assert.equal(weights.judgeWeight, 0.7);
  assert.equal(weights.publicWeight, 0.3);
  assert.equal(rankings[0].projectId, 'p1');
  assert.equal(rankings[0].avgJudgeScore, 38);
  assert.equal(rankings[0].publicVotes, 1);
  assert.equal(rankings[1].projectId, 'p2');
  assert.equal(rankings[1].publicVotes, 2);
});

test('server/db.js and server/api.js wire judge_scores schema and 403-protected endpoints', () => {
  const dbSrc = fs.readFileSync(path.join(ROOT, 'server/db.js'), 'utf8');
  const apiSrc = fs.readFileSync(path.join(ROOT, 'server/api.js'), 'utf8');
  assert.match(dbSrc, /CREATE TABLE IF NOT EXISTS judge_scores/);
  assert.match(dbSrc, /UNIQUE\(projectId, judgeWallet\)/);
  assert.match(apiSrc, /\/api\/judge-scores/);
  assert.match(apiSrc, /\/api\/rankings\/combined/);
  assert.match(apiSrc, /sendJson\(res, 403/);
});
