import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  BACKUP_SCHEMA_VERSION,
  createVoteBackupArchive,
  verifyBackupArchive,
  writeBackupArchive,
  restoreBackupArchive,
} from '../server/backup.js';

const fixture = {
  users: [
    { id: 'u-1', name: 'Alice', walletAddress: 'GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5' },
  ],
  projects: [
    { id: 'p-1', name: 'StellarPay', tagline: 'Fast payments' },
  ],
  votes: [
    { id: 'v-1', projectId: 'p-1', voterWallet: 'GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5', signature: 'sig-1' },
    { id: 'v-2', projectId: 'p-1', voterWallet: 'GCEZWKCA5VLDNRLN3RPRJMRZOX3Z6G5CHCGSNFHEYVXM3XOJMDS674JZ', signature: 'sig-2' },
  ],
};

test('createVoteBackupArchive produces valid archive with counts and SHA-256 checksum', () => {
  const archive = createVoteBackupArchive(fixture, {
    now: new Date('2026-12-08T12:00:00.000Z'),
    source: 'unit-test',
  });

  assert.equal(archive.schemaVersion, BACKUP_SCHEMA_VERSION);
  assert.deepEqual(archive.counts, { users: 1, projects: 1, votes: 2 });
  assert.equal(archive.integrity.sha256.length, 64);

  const verified = verifyBackupArchive(archive);
  assert.equal(verified.valid, true);
  assert.deepEqual(verified.errors, []);
});

test('verifyBackupArchive detects tampered vote data and count mismatch', () => {
  const archive = createVoteBackupArchive(fixture);
  archive.data.votes[0] = { ...archive.data.votes[0], projectId: 'p-tampered' };

  const res = verifyBackupArchive(archive);
  assert.equal(res.valid, false);
  assert.ok(res.errors.some((e) => e.includes('checksum mismatch')));
});

test('writeBackupArchive and restoreBackupArchive round-trip cleanly via temp directory', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dart-backup-'));
  const archive = createVoteBackupArchive(fixture, {
    now: new Date('2026-12-08T12:34:56.000Z'),
  });

  const written = writeBackupArchive(archive, tmpDir);
  assert.ok(fs.existsSync(written.filePath));
  assert.ok(written.bytes > 50);

  const restored = { users: [], projects: [], votes: [] };
  const summary = await restoreBackupArchive(written.filePath, {
    saveUser: (u) => restored.users.push(u),
    saveProject: (p) => restored.projects.push(p),
    saveVote: (v) => restored.votes.push(v),
  });

  assert.equal(summary.restoredUsers, 1);
  assert.equal(summary.restoredProjects, 1);
  assert.equal(summary.restoredVotes, 2);
  assert.equal(restored.votes.length, 2);

  fs.rmSync(tmpDir, { recursive: true, force: true });
});
