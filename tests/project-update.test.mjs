import test from 'node:test';
import assert from 'node:assert/strict';
import { applyProjectUpdate } from '../server/project-update.js';

const baseProject = {
  id: 'proj-1',
  name: 'Old Name',
  tagline: 'Old Tagline',
  description: 'Old Desc',
  submittedBy: 'GOWNER123'
};

test('applyProjectUpdate allows original submitter to edit before deadline', () => {
  let saved = null;
  const res = applyProjectUpdate(
    'proj-1',
    { name: '  New Name  ', tagline: 'Updated Tagline', submittedBy: 'GHACKER' },
    { Authorization: 'Bearer gowner123' },
    {
      findProjectById: () => baseProject,
      persistProject: (p) => { saved = p; return p; },
      deadlineIso: '2099-01-01T00:00:00Z',
      nowMs: Date.parse('2026-04-01T00:00:00Z')
    }
  );
  assert.equal(res.statusCode, 200);
  assert.equal(saved.name, 'New Name');
  assert.equal(saved.tagline, 'Updated Tagline');
  assert.equal(saved.submittedBy, 'GOWNER123');
});

test('applyProjectUpdate rejects unauthorized wallets with 403', () => {
  const res = applyProjectUpdate(
    'proj-1',
    { name: 'Hijack' },
    { Authorization: 'Bearer GOTHER999' },
    { findProjectById: () => baseProject, persistProject: (p) => p }
  );
  assert.equal(res.statusCode, 403);
  assert.equal(res.body.ok, false);
});

test('applyProjectUpdate rejects edits after the configured deadline', () => {
  const res = applyProjectUpdate(
    'proj-1',
    { name: 'Late Edit' },
    { 'x-wallet-address': 'GOWNER123' },
    {
      findProjectById: () => baseProject,
      persistProject: (p) => p,
      deadlineIso: '2026-04-01T00:00:00Z',
      nowMs: Date.parse('2026-04-02T00:00:00Z')
    }
  );
  assert.equal(res.statusCode, 403);
  assert.match(res.body.error, /deadline/i);
});
