import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const MIGRATIONS_DIR = path.join(__dirname, 'migrations');
export const INITIAL_MIGRATION_PATH = path.join(MIGRATIONS_DIR, '001_initial_schema.sql');

export const CORE_TABLES = ['users', 'hackathons', 'projects', 'votes', 'judge_scores'];

export function loadInitialSchemaSql() {
  return fs.readFileSync(INITIAL_MIGRATION_PATH, 'utf8');
}

export function applyInitialSchema(db) {
  const sql = loadInitialSchemaSql();
  db.exec(sql);
  // Idempotent additive columns for legacy databases created before migration 001
  const safeAlter = [
    'ALTER TABLE users ADD COLUMN pollar_user_id TEXT',
    'ALTER TABLE users ADD COLUMN display_name TEXT',
    'ALTER TABLE users ADD COLUMN stellar_wallet TEXT',
    'ALTER TABLE users ADD COLUMN last_seen TEXT',
    'ALTER TABLE projects ADD COLUMN submitter_wallet TEXT',
    'ALTER TABLE projects ADD COLUMN created_at TEXT',
  ];
  for (const stmt of safeAlter) {
    try {
      db.exec(stmt);
    } catch {
      // Column already exists
    }
  }
}
