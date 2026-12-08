#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import {
  createVoteBackupArchive,
  verifyBackupArchive,
  writeBackupArchive,
} from '../server/backup.js';

function parseArgs(argv) {
  const opts = {
    outDir: path.join(process.cwd(), 'backups'),
    verifyFile: null,
  };
  for (const arg of argv) {
    if (arg.startsWith('--out=')) {
      opts.outDir = path.resolve(arg.slice('--out='.length));
    } else if (arg.startsWith('--verify=')) {
      opts.verifyFile = path.resolve(arg.slice('--verify='.length));
    }
  }
  return opts;
}

async function fetchSnapshotData() {
  const apiUrl = process.env.DART_API_URL;
  if (apiUrl) {
    const base = apiUrl.replace(/\/$/, '');
    const [usersRes, projectsRes, votesRes] = await Promise.all([
      fetch(`${base}/api/users`),
      fetch(`${base}/api/projects`),
      fetch(`${base}/api/votes`),
    ]);
    if (!usersRes.ok || !projectsRes.ok || !votesRes.ok) {
      throw new Error('Failed to fetch snapshot collections from DART_API_URL');
    }
    const [u, p, v] = await Promise.all([usersRes.json(), projectsRes.json(), votesRes.json()]);
    return {
      source: base,
      users: u.users || [],
      projects: p.projects || [],
      votes: v.votes || [],
    };
  }

  // Read-only queries against SQLite without locking live readers
  const { getAllUsers, getAllProjects, getAllVotes } = await import('../server/db.js');
  return {
    source: 'sqlite',
    users: getAllUsers(),
    projects: getAllProjects(),
    votes: getAllVotes(),
  };
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));

  if (opts.verifyFile) {
    const archive = JSON.parse(fs.readFileSync(opts.verifyFile, 'utf8'));
    const check = verifyBackupArchive(archive);
    console.log(JSON.stringify({ ok: check.valid, file: opts.verifyFile, errors: check.errors }, null, 2));
    process.exit(check.valid ? 0 : 1);
  }

  const snapshot = await fetchSnapshotData();
  const archive = createVoteBackupArchive(snapshot, { source: snapshot.source });
  const check = verifyBackupArchive(archive);
  if (!check.valid) {
    throw new Error(`Self-verification failed: ${check.errors.join('; ')}`);
  }

  const written = writeBackupArchive(archive, opts.outDir);
  console.log(
    JSON.stringify(
      {
        ok: true,
        ...written,
        counts: archive.counts,
        sha256: archive.integrity.sha256,
      },
      null,
      2,
    ),
  );
}

main().catch((err) => {
  console.error('Backup failed:', err.message);
  process.exit(1);
});
