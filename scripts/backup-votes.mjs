#!/usr/bin/env node
/**
 * Repeatable CLI backup & verification script for Dart SQLite vote snapshots.
 * Uses node:sqlite (Node 22.5+) with read-only PRAGMA query_only=ON, or falls back
 * to sqlite3 -readonly -json on older Node versions so live reads are never locked.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

export const BACKUP_SCHEMA_VERSION = '1.0.0';

export function computeSnapshotChecksum(tables) {
  return crypto
    .createHash('sha256')
    .update(JSON.stringify(tables))
    .digest('hex');
}

async function readTablesReadOnly(resolvedDb) {
  try {
    const { DatabaseSync } = await import('node:sqlite');
    const db = new DatabaseSync(resolvedDb, { readOnly: true });
    try {
      db.exec('PRAGMA query_only = ON;');
      db.exec('BEGIN DEFERRED;');
      const users = db.prepare('SELECT * FROM users ORDER BY created_at ASC, id ASC').all();
      const projects = db.prepare('SELECT * FROM projects ORDER BY submitted_at ASC, id ASC').all();
      const votes = db.prepare('SELECT * FROM votes ORDER BY voted_at ASC, id ASC').all();
      db.exec('COMMIT;');
      return { users, projects, votes };
    } catch (err) {
      try { db.exec('ROLLBACK;'); } catch {}
      throw err;
    } finally {
      db.close();
    }
  } catch (err) {
    if (err?.code !== 'ERR_UNKNOWN_BUILTIN_MODULE') throw err;
    const queryJson = (sql) => {
      const out = execFileSync('sqlite3', ['-readonly', '-json', resolvedDb, sql], { encoding: 'utf8' }).trim();
      return out ? JSON.parse(out) : [];
    };
    return {
      users: queryJson('SELECT * FROM users ORDER BY created_at ASC, id ASC;'),
      projects: queryJson('SELECT * FROM projects ORDER BY submitted_at ASC, id ASC;'),
      votes: queryJson('SELECT * FROM votes ORDER BY voted_at ASC, id ASC;'),
    };
  }
}

export async function exportVoteBackup({ dbPath, outputPath, outDir } = {}) {
  const resolvedDb = path.resolve(dbPath || path.join(process.cwd(), 'dart.sqlite'));
  if (!fs.existsSync(resolvedDb)) {
    throw new Error(`Database file not found: ${resolvedDb}`);
  }

  const tables = await readTablesReadOnly(resolvedDb);
  const createdAt = new Date().toISOString();
  const snapshot = {
    schemaVersion: BACKUP_SCHEMA_VERSION,
    createdAt,
    sourceDb: path.basename(resolvedDb),
    counts: {
      users: tables.users.length,
      projects: tables.projects.length,
      votes: tables.votes.length,
    },
    checksumSha256: computeSnapshotChecksum(tables),
    tables,
  };

  const stamp = createdAt.replace(/[:.]/g, '-');
  const targetDir = path.resolve(outDir || path.join(process.cwd(), 'backups'));
  const targetFile = outputPath
    ? path.resolve(outputPath)
    : path.join(targetDir, `dart-votes-backup-${stamp}.json`);

  fs.mkdirSync(path.dirname(targetFile), { recursive: true });
  fs.writeFileSync(targetFile, JSON.stringify(snapshot, null, 2) + '\n', 'utf8');
  return { filePath: targetFile, snapshot };
}

export function verifyVoteBackup(backupPath) {
  const resolved = path.resolve(backupPath);
  const raw = fs.readFileSync(resolved, 'utf8');
  const parsed = JSON.parse(raw);
  if (!parsed || typeof parsed !== 'object' || !parsed.tables) {
    return { valid: false, reason: 'Missing tables payload' };
  }
  const expected = computeSnapshotChecksum(parsed.tables);
  const valid = expected === parsed.checksumSha256;
  return {
    valid,
    expectedChecksum: expected,
    recordedChecksum: parsed.checksumSha256,
    counts: parsed.counts,
  };
}

function parseArgs(argv) {
  const opts = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--db') opts.dbPath = argv[++i];
    else if (a === '--out-dir') opts.outDir = argv[++i];
    else if (a === '--output') opts.outputPath = argv[++i];
    else if (a === '--verify') opts.verify = argv[++i];
  }
  return opts;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.verify) {
    const res = verifyVoteBackup(opts.verify);
    console.log(JSON.stringify(res, null, 2));
    process.exit(res.valid ? 0 : 1);
  }
  const { filePath, snapshot } = await exportVoteBackup(opts);
  console.log(JSON.stringify({ ok: true, filePath, counts: snapshot.counts, checksumSha256: snapshot.checksumSha256 }, null, 2));
}
