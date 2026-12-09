import test from 'node:test';
import assert from 'node:assert/strict';
import { softDeleteProject, excludeArchivedProjects } from '../server/project-delete.js';

const sampleProject = { id: 'p-1', name: 'Demo', submittedBy: 'GOWNER1' };

test('softDeleteProject allows owner and admin to archive project and excludes archived from public list', () => {
  let stored = null;
  const ownerRes = softDeleteProject('p-1', { Authorization: 'Bearer GOWNER1' }, {
    findProjectById: () => sampleProject,
    findUserByWallet: () => null,
    persistProject: (p) => { stored = p; return p; },
    nowMs: Date.parse('2026-04-05T00:00:00Z')
  });
  assert.equal(ownerRes.statusCode, 200);
  assert.equal(stored.status, 'archived');
  assert.equal(stored.deletedAt, '2026-04-05T00:00:00.000Z');

  const visible = excludeArchivedProjects([stored, { id: 'p-2', name: 'Active' }]);
  assert.deepEqual(visible.map(p => p.id), ['p-2']);

  const adminRes = softDeleteProject('p-1', { 'x-wallet-address': 'GADMIN9' }, {
    findProjectById: () => sampleProject,
    findUserByWallet: () => ({ walletAddress: 'GADMIN9', role: 'admin' }),
    persistProject: (p) => p
  });
  assert.equal(adminRes.statusCode, 200);
});

test('softDeleteProject returns 403 for unauthorized wallet and 401 when unauthenticated', () => {
  const unauth = softDeleteProject('p-1', {}, {
    findProjectById: () => sampleProject,
    findUserByWallet: () => null,
    persistProject: (p) => p
  });
  assert.equal(unauth.statusCode, 401);

  const forbidden = softDeleteProject('p-1', { Authorization: 'Bearer GSTRANGER' }, {
    findProjectById: () => sampleProject,
    findUserByWallet: () => ({ walletAddress: 'GSTRANGER', role: 'voter' }),
    persistProject: (p) => p
  });
  assert.equal(forbidden.statusCode, 403);
});
