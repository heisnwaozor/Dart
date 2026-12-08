import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export const EMPTY_MERKLE_ROOT = crypto
  .createHash('sha256')
  .update('dart:empty-vote-set:v1')
  .digest('hex');

function sha256Hex(value) {
  return crypto.createHash('sha256').update(value).digest('hex');
}

/**
 * Computes a canonical SHA-256 leaf hash for a single vote record.
 */
export function computeVoteLeafHash(vote) {
  const canonical = JSON.stringify({
    id: String(vote.id ?? ''),
    projectId: String(vote.projectId ?? vote.project_id ?? ''),
    voterWallet: String(vote.voterWallet ?? vote.voter_wallet ?? ''),
    score: Number(vote.score ?? 1),
    signature: String(vote.signature ?? ''),
    scheme: String(vote.scheme ?? ''),
    txHash: String(vote.txHash ?? vote.tx_hash ?? ''),
    votedAt: String(vote.votedAt ?? vote.voted_at ?? ''),
  });
  return sha256Hex(`leaf:${canonical}`);
}

/**
 * Computes a deterministic binary SHA-256 Merkle root from an array of votes.
 * Leaves are sorted lexicographically so the root is invariant to query order.
 */
export function computeMerkleRoot(votes) {
  if (!Array.isArray(votes) || votes.length === 0) {
    return {
      merkleRoot: EMPTY_MERKLE_ROOT,
      leafCount: 0,
      leaves: [],
    };
  }

  const leaves = votes.map(computeVoteLeafHash).sort();
  let level = [...leaves];

  while (level.length > 1) {
    const nextLevel = [];
    for (let i = 0; i < level.length; i += 2) {
      const left = level[i];
      const right = i + 1 < level.length ? level[i + 1] : left;
      nextLevel.push(sha256Hex(`node:${left}:${right}`));
    }
    level = nextLevel;
  }

  return {
    merkleRoot: level[0],
    leafCount: leaves.length,
    leaves,
  };
}

/**
 * Signs a snapshot checkpoint payload using HMAC-SHA256 when a signing key is provided,
 * or produces a deterministic self-contained integrity digest.
 */
export function signSnapshotPayload(payload, signingSecret) {
  const canonical = JSON.stringify({
    snapshotDate: payload.snapshotDate,
    createdAt: payload.createdAt,
    voteCount: payload.voteCount,
    merkleRoot: payload.merkleRoot,
    previousRoot: payload.previousRoot ?? null,
  });

  if (signingSecret) {
    return crypto.createHmac('sha256', signingSecret).update(canonical).digest('hex');
  }
  return sha256Hex(`checkpoint:${canonical}`);
}

/**
 * Creates a verifiable daily Merkle root checkpoint from the active vote set.
 */
export function createDailyMerkleSnapshot(votes, options = {}) {
  const now = options.now instanceof Date ? options.now : new Date();
  const createdAt = now.toISOString();
  const snapshotDate = options.snapshotDate || createdAt.slice(0, 10);
  const previousRoot = options.previousRoot ?? null;
  const { merkleRoot, leafCount } = computeMerkleRoot(votes);

  const base = {
    id: `merkle-${snapshotDate}-${merkleRoot.slice(0, 12)}`,
    snapshotDate,
    createdAt,
    voteCount: leafCount,
    merkleRoot,
    previousRoot,
    signatureScheme: options.signingSecret ? 'hmac-sha256' : 'sha256-digest',
  };

  return {
    ...base,
    checkpointHash: signSnapshotPayload(base, options.signingSecret),
  };
}

/**
 * Publicly verifies a stored Merkle snapshot against a vote set and/or its checkpoint hash.
 */
export function verifyMerkleSnapshot(snapshot, options = {}) {
  const errors = [];

  if (!snapshot || typeof snapshot !== 'object') {
    return { valid: false, errors: ['Snapshot object is required'] };
  }

  const expectedHash = signSnapshotPayload(snapshot, options.signingSecret);
  if (snapshot.checkpointHash !== expectedHash) {
    errors.push('Checkpoint signature/hash mismatch');
  }

  if (Array.isArray(options.votes)) {
    const recomputed = computeMerkleRoot(options.votes);
    if (recomputed.leafCount !== snapshot.voteCount) {
      errors.push(`Vote count mismatch: expected ${snapshot.voteCount}, got ${recomputed.leafCount}`);
    }
    if (recomputed.merkleRoot !== snapshot.merkleRoot) {
      errors.push(`Merkle root mismatch: expected ${snapshot.merkleRoot}, got ${recomputed.merkleRoot}`);
    }
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}

/**
 * Append-only JSONL / file-backed store for daily Merkle root checkpoints.
 */
export class FileMerkleSnapshotStore {
  constructor(filePath = path.join(process.cwd(), 'snapshots', 'merkle-snapshots.jsonl')) {
    this.filePath = filePath;
  }

  list() {
    if (!fs.existsSync(this.filePath)) {
      return [];
    }
    const raw = fs.readFileSync(this.filePath, 'utf8').trim();
    if (!raw) return [];
    return raw
      .split('\n')
      .filter(Boolean)
      .map((line) => JSON.parse(line));
  }

  getLatest() {
    const items = this.list();
    return items.length > 0 ? items[items.length - 1] : null;
  }

  getByDate(snapshotDate) {
    return this.list().find((item) => item.snapshotDate === snapshotDate) ?? null;
  }

  append(snapshot) {
    fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
    fs.appendFileSync(this.filePath, `${JSON.stringify(snapshot)}\n`, 'utf8');
    return snapshot;
  }
}

/**
 * Ensures the SQLite merkle_snapshots table exists and records a checkpoint row.
 */
export function ensureMerkleSnapshotsTable(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS merkle_snapshots (
      id TEXT PRIMARY KEY,
      snapshot_date TEXT UNIQUE NOT NULL,
      created_at TEXT NOT NULL,
      vote_count INTEGER NOT NULL,
      merkle_root TEXT NOT NULL,
      previous_root TEXT,
      signature_scheme TEXT NOT NULL,
      checkpoint_hash TEXT NOT NULL
    );
  `);
}

export function recordDailySnapshot({ votes, store, signingSecret, now }) {
  const latest = store.getLatest();
  const snapshot = createDailyMerkleSnapshot(votes, {
    now,
    previousRoot: latest ? latest.merkleRoot : null,
    signingSecret,
  });

  const existingToday = store.getByDate(snapshot.snapshotDate);
  if (existingToday && existingToday.merkleRoot === snapshot.merkleRoot) {
    return { created: false, snapshot: existingToday };
  }

  store.append(snapshot);
  return { created: true, snapshot };
}
