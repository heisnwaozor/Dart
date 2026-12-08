import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  validateStatusPayload,
  validateVotesExportPayload,
  buildChecklistReport
} from '../scripts/verify-post-migration.mjs';

test('POST_MIGRATION_VERIFICATION.md includes all 6 mandatory end-to-end sign-off items', () => {
  const doc = fs.readFileSync(
    path.join(process.cwd(), 'docs/POST_MIGRATION_VERIFICATION.md'),
    'utf8'
  );
  const required = [
    /Social & Email OTP login provisions wallet and persists user in DB/i,
    /Builder project submission persists across browsers and hard refreshes/i,
    /Signed SEP-53 ballot updates leaderboard in real time and enforces 1-vote-per-wallet/i,
    /Audit explorer displays proof envelope and valid Merkle root/i,
    /Verified votes export downloads valid JSON/i,
    /Malware & security check passes on production release/i
  ];
  for (const rx of required) {
    assert.match(doc, rx);
  }
});

test('validateStatusPayload accepts valid stats and rejects malformed payloads', () => {
  assert.equal(
    validateStatusPayload({ stats: { usersCount: 3, projectsCount: 5, votesCount: 10 } }).ok,
    true
  );
  assert.equal(validateStatusPayload({ stats: { usersCount: 'bad' } }).ok, false);
  assert.equal(validateStatusPayload(null).ok, false);
});

test('validateVotesExportPayload verifies exported JSON vote schema', () => {
  assert.deepEqual(
    validateVotesExportPayload({
      votes: [{ id: 'v1', projectId: 'p1', voterWallet: 'GABC123' }]
    }),
    { ok: true, count: 1, reason: null }
  );
  assert.equal(
    validateVotesExportPayload({ votes: [{ id: 'v1' }] }).ok,
    false
  );
});

test('buildChecklistReport aggregates pass/fail counts accurately', () => {
  const passReport = buildChecklistReport([
    { name: 'a', ok: true },
    { name: 'b', ok: true }
  ]);
  assert.equal(passReport.ok, true);
  assert.equal(passReport.passed, 2);
  assert.equal(passReport.failed, 0);

  const failReport = buildChecklistReport([
    { name: 'a', ok: true },
    { name: 'b', ok: false }
  ]);
  assert.equal(failReport.ok, false);
  assert.equal(failReport.failed, 1);
});
