# Vote Set Backup & Restore Guide

## Create a Point-in-Time Snapshot

```bash
node scripts/backup-votes.mjs --db ./dart.sqlite --out-dir ./backups
```

The script opens `dart.sqlite` in read-only mode (`PRAGMA query_only = ON` via `node:sqlite`, or `sqlite3 -readonly -json` fallback) so live API reads are never blocked. It writes a timestamped JSON archive containing `users`, `projects`, `votes`, row counts, and a SHA-256 `checksumSha256`.

## Verify Backup Integrity

```bash
node scripts/backup-votes.mjs --verify ./backups/dart-votes-backup-<timestamp>.json
```

Exits with code `0` if the SHA-256 checksum matches and `1` if tampered or corrupted.

## Restore from a Backup Snapshot

1. Stop the running Dart server (`server.js`).
2. Back up any existing `dart.sqlite` file (`mv dart.sqlite dart.sqlite.bak`).
3. Verify the target archive with `--verify` before restoring.
4. Initialize the schema via `server/db.js`, then replay `tables.users`, `tables.projects`, and `tables.votes` inside a single SQLite transaction (`BEGIN IMMEDIATE ... COMMIT`).
5. Restart the server and confirm counts via `GET /api/status`.
