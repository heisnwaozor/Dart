import fs from 'node:fs';
import path from 'node:path';
import { getAllVotes } from '../server/db.js';
import { createMerkleSnapshot } from '../server/merkle.js';

const outFile = process.env.MERKLE_SNAPSHOT_FILE || path.join(process.cwd(), 'data', 'merkle-snapshots.json');
fs.mkdirSync(path.dirname(outFile), { recursive: true });

let existing = [];
if (fs.existsSync(outFile)) {
  try {
    existing = JSON.parse(fs.readFileSync(outFile, 'utf8'));
    if (!Array.isArray(existing)) existing = [];
  } catch {
    existing = [];
  }
}

const votes = getAllVotes();
const snapshot = createMerkleSnapshot(votes);
existing.push(snapshot);
fs.writeFileSync(outFile, JSON.stringify(existing, null, 2) + '\n');
console.log(JSON.stringify({ ok: true, snapshot, totalSnapshots: existing.length }));
