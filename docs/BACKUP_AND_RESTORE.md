# Dart Vote Set Backup & Restore Guide

## Creating a Point-in-Time Backup

Run the repeatable CLI script to export all `users`, `projects`, and signed `votes` into a SHA-256 verified JSON archive without locking live reads:

```bash
node scripts/backup-votes.mjs --out=./backups
```

To back up from a remote deployed backend instead of local SQLite:

```bash
DART_API_URL=https://your-dart-backend.example.com node scripts/backup-votes.mjs --out=./backups
```

## Verifying a Backup Archive

Before restoring or archiving off-site, verify the integrity checksum and record counts:

```bash
node scripts/backup-votes.mjs --verify=./backups/dart-backup-2026-12-08T00-00-00-000Z.json
```

## Restoring from an Archive

1. Stop any active write traffic (or close voting via the admin endpoint).
2. Verify the target archive with `--verify`.
3. Import records programmatically using `restoreBackupArchive` from `server/backup.js`:

```js
import { restoreBackupArchive } from './server/backup.js';
import { saveUser, saveProject, castVote } from './server/db.js';

await restoreBackupArchive('./backups/dart-backup-2026-12-08T00-00-00-000Z.json', {
  saveUser,
  saveProject,
  saveVote: castVote,
});
```

4. Re-verify total counts via `GET /api/stats` and confirm the Merkle root matches the latest daily checkpoint.
