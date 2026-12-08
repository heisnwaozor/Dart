import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isModerationAdmin,
  validateModerationPayload,
  filterVisibleProjects
} from '../server/projectModeration.js';

test('isModerationAdmin blocks non-admin requests and accepts valid admin credentials', () => {
  const env = { ADMIN_API_SECRET: 'dart-mod-secret-2026' };
  assert.equal(isModerationAdmin({ headers: {} }, env), false);
  assert.equal(isModerationAdmin({ headers: { authorization: 'Bearer wrong' } }, env), false);
  assert.equal(isModerationAdmin({ headers: { 'x-admin-secret': 'dart-mod-secret-2026' } }, env), true);
  assert.equal(
    isModerationAdmin({ headers: { authorization: 'Bearer dart-mod-secret-2026' } }, env),
    true
  );
});

test('validateModerationPayload requires a reason when hiding and clears reason when restoring', () => {
  assert.equal(validateModerationPayload({}).valid, false);
  assert.equal(validateModerationPayload({ isHidden: true, reason: '   ' }).valid, false);

  const hide = validateModerationPayload({ isHidden: true, reason: 'Duplicate spam submission' });
  assert.equal(hide.valid, true);
  assert.equal(hide.isHidden, true);
  assert.equal(hide.reason, 'Duplicate spam submission');

  const restore = validateModerationPayload({ isHidden: false });
  assert.equal(restore.valid, true);
  assert.equal(restore.isHidden, false);
  assert.equal(restore.reason, null);
});

test('filterVisibleProjects hides moderated projects from public grids and leaderboards immediately', () => {
  const all = [
    { id: 'proj_1', name: 'Solaris', isHidden: false },
    { id: 'proj_2', name: 'SpamEntry', isHidden: true, moderationReason: 'Policy violation' },
    { id: 'proj_3', name: 'SuperSwap', isHidden: false }
  ];

  const publicList = filterVisibleProjects(all);
  assert.deepEqual(
    publicList.map(p => p.id),
    ['proj_1', 'proj_3']
  );

  const adminList = filterVisibleProjects(all, { includeHidden: true });
  assert.equal(adminList.length, 3);
});
