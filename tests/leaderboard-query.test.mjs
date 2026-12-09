import test from 'node:test';
import assert from 'node:assert/strict';
import {
  LEADERBOARD_INDEX_STATEMENTS,
  LEADERBOARD_QUERY_SQL,
  PROJECT_AUDIT_VOTES_SQL,
  applyPerformanceIndexes,
  buildExplainQueryPlanSql,
  usesIndexScan,
} from '../server/leaderboardQuery.js';

test('LEADERBOARD_INDEX_STATEMENTS defines covering/composite indexes on votes and projects', () => {
  const joined = LEADERBOARD_INDEX_STATEMENTS.join('\n');
  assert.ok(joined.includes('ON votes (project_id, voted_at DESC)'));
  assert.ok(joined.includes('ON projects (public_votes_count DESC'));
  assert.ok(joined.includes('ON projects (hackathon_id, public_votes_count DESC)'));
});

test('applyPerformanceIndexes executes all index DDL statements on db adapter', () => {
  const executed = [];
  const count = applyPerformanceIndexes({ exec: (sql) => executed.push(sql) });
  assert.equal(count, LEADERBOARD_INDEX_STATEMENTS.length);
  assert.equal(executed.length, LEADERBOARD_INDEX_STATEMENTS.length);
});

test('usesIndexScan verifies EXPLAIN QUERY PLAN uses index scans instead of full table scans', () => {
  assert.ok(buildExplainQueryPlanSql(LEADERBOARD_QUERY_SQL).startsWith('EXPLAIN QUERY PLAN'));
  assert.ok(buildExplainQueryPlanSql(PROJECT_AUDIT_VOTES_SQL).includes('ORDER BY voted_at DESC'));

  assert.equal(
    usesIndexScan([{ detail: 'SEARCH votes USING INDEX idx_votes_project_voted_at (project_id=?)' }]),
    true
  );
  assert.equal(
    usesIndexScan([{ detail: 'SCAN projects' }]),
    false
  );
});
