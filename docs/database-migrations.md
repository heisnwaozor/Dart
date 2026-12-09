# Database Migration Strategy & Rollback Plan

## 1. Versioning Convention
Migrations live in `server/migrations.js` as strictly increasing integer versions (`001_initial_schema`, `002_leaderboard_and_audit_indexes`, etc.). Every migration MUST provide both idempotent `up` SQL and reversible `down` SQL tracked in `schema_migrations`.

## 2. Pre-Migration Backup Checklist
1. Enable maintenance / read-only mode before destructive DDL changes.
2. Take a verified snapshot:
   - SQLite: `sqlite3 dart.sqlite ".backup 'backups/dart-$(date -u +%Y%m%dT%H%M%SZ).sqlite'"`
   - PostgreSQL / Supabase: `pg_dump --format=custom --file=backups/dart-$(date -u +%Y%m%dT%H%M%SZ).dump "$DATABASE_URL"`
3. Confirm backup file size > 0 and restore-test in staging.

## 3. Forward Migration Workflow
1. Run `validateMigrationSequence()` and `planMigrations(appliedVersions)` to preview pending `up` steps.
2. Execute `applyMigrations()` inside a transaction.
3. Verify `GET /api/status` row counts (`usersCount`, `projectsCount`, `votesCount`).

## 4. Rollback Procedure
1. Compute reverse plan via `planMigrations(appliedVersions, targetSafeVersion)`.
2. Execute `down` SQL in descending version order.
3. If data loss occurred, restore the pre-migration backup snapshot and re-verify `/api/status`.
