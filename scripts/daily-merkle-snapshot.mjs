#!/usr/bin/env node
import path from 'node:path';
import {
  FileMerkleSnapshotStore,
  recordDailySnapshot,
  verifyMerkleSnapshot,
} from '../server/merkle-snapshots.js';

async function loadVotes() {
  const apiUrl = process.env.DART_API_URL;
  if (apiUrl) {
    const res = await fetch(`${apiUrl.replace(/\/$/, '')}/api/votes`);
    if (!res.ok) {
      throw new Error(`Failed to fetch votes from ${apiUrl}: HTTP ${res.status}`);
    }
    const payload = await res.json();
    return Array.isArray(payload.votes) ? payload.votes : [];
  }

  const { getAllVotes } = await import('../server/db.js');
  return getAllVotes();
}

async function main() {
  const outputPath =
    process.env.MERKLE_SNAPSHOT_LOG ||
    path.join(process.cwd(), 'snapshots', 'merkle-snapshots.jsonl');
  const signingSecret = process.env.MERKLE_SNAPSHOT_SECRET || undefined;

  const votes = await loadVotes();
  const store = new FileMerkleSnapshotStore(outputPath);
  const { created, snapshot } = recordDailySnapshot({
    votes,
    store,
    signingSecret,
  });

  const verification = verifyMerkleSnapshot(snapshot, { votes, signingSecret });
  if (!verification.valid) {
    throw new Error(`Snapshot self-verification failed: ${verification.errors.join('; ')}`);
  }

  console.log(
    JSON.stringify(
      {
        ok: true,
        created,
        outputPath,
        snapshot,
      },
      null,
      2,
    ),
  );
}

main().catch((err) => {
  console.error('Daily Merkle snapshot failed:', err.message);
  process.exit(1);
});
