import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { BACKUP_SCHEMA_VERSION, exportVoteBackup, verifyVoteBackup } from '../scripts/backup-votes.mjs';

function makeTempDb() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dart-backup-test-'));
  const dbPath = path.join(dir, 'dart.sqlite');
  const sql = [
    'CREATE TABLE users (id TEXT PRIMARY KEY, name TEXT, wallet_address TEXT, created_at TEXT);',
    'CREATE TABLE projects (id TEXT PRIMARY KEY, name TEXT, submitted_at TEXT);',
    'CREATE TABLE votes (id TEXT PRIMARY KEY, project_id TEXT, voter_wallet TEXT, signature TEXT, voted_at TEXT);',
    "INSERT INTO users VALUES ('u1', 'Alice', 'GAAA', '2026-12-01T00:00:00Z');",
    "INSERT INTO projects VALUES ('p1', 'Solaris', '2026-12-01T01:00:00Z');",
    "INSERT INTO votes VALUES ('v1', 'p1', 'GAAA', 'sig_abc', '2026-12-01T02:00:00Z');",
  ].join('\n');
  execFileSync('sqlite3', [dbPath], { input: sql });
  return { dir, dbPath };
}

test('exportVoteBackup creates verifiable JSON archive with counts and checksum', async () => {
  const { dir, dbPath } = makeTempDb();
  const outDir = path.join(dir, 'backups');
  const { filePath, snapshot } = await exportVoteBackup({ dbPath, outDir });
  assert.ok(fs.existsSync(filePath));
  assert.equal(snapshot.schemaVersion, BACKUP_SCHEMA_VERSION);
  assert.deepEqual(snapshot.counts, { users: 1, projects: 1, votes: 1 });
  const v = verifyVoteBackup(filePath);
  assert.equal(v.valid, true);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('verifyVoteBackup detects tampered snapshot data', async () => {
  const { dir, dbPath } = makeTempDb();
  const outPath = path.join(dir, 'snap.json');
  await exportVoteBackup({ dbPath, outputPath: outPath });
  const data = JSON.parse(fs.readFileSync(outPath, 'utf8'));
  data.tables.votes[0].signature = 'tampered_sig';
  fs.writeFileSync(outPath, JSON.stringify(data));
  const v = verifyVoteBackup(outPath);
  assert.equal(v.valid, false);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('exportVoteBackup rejects clearly when DB file does not exist', async () => {
  await assert.rejects(
    () => exportVoteBackup({ dbPath: '/tmp/nonexistent-dart-db-99999.sqlite' }),
    /Database file not found/
  );
});

test('CLI supports end-to-end export and --verify exit 0', () => {
  const { dir, dbPath } = makeTempDb();
  const outPath = path.join(dir, 'cli-backup.json');
  const out = execFileSync(process.execPath, ['scripts/backup-votes.mjs', '--db', dbPath, '--output', outPath], { encoding: 'utf8' });
  const parsed = JSON.parse(out);
  assert.equal(parsed.ok, true);
  assert.equal(parsed.counts.votes, 1);
  const verifyOut = execFileSync(process.execPath, ['scripts/backup-votes.mjs', '--verify', outPath], { encoding: 'utf8' });
  assert.equal(JSON.parse(verifyOut).valid, true);
  fs.rmSync(dir, { recursive: true, force: true });
});
