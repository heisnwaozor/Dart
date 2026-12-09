import test from 'node:test';
import assert from 'node:assert/strict';
import { CORE_TABLES, loadInitialSchemaSql, applyInitialSchema } from '../server/schema.js';

test('001_initial_schema.sql defines all core tables and indexes', () => {
  const sql = loadInitialSchemaSql();
  for (const table of CORE_TABLES) {
    assert.match(sql, new RegExp(`CREATE TABLE IF NOT EXISTS ${table}\\b`, 'i'), `Missing table ${table}`);
  }
  assert.match(sql, /PRAGMA foreign_keys = ON;/i);
  assert.match(sql, /pollar_user_id TEXT UNIQUE/i);
  assert.match(sql, /wallet_address TEXT UNIQUE NOT NULL/i);
  assert.ok(sql.includes('REFERENCES projects(id) ON DELETE CASCADE'));
  assert.ok(sql.includes('CREATE INDEX IF NOT EXISTS idx_votes_project ON votes(project_id)'));
  assert.ok(sql.includes('CREATE INDEX IF NOT EXISTS idx_projects_votes ON projects(public_votes_count DESC)'));
});

test('applyInitialSchema executes migration SQL and idempotent legacy column guards', () => {
  const executed = [];
  const fakeDb = {
    exec(stmt) {
      executed.push(stmt);
      if (stmt.startsWith('ALTER TABLE')) {
        throw new Error('duplicate column name');
      }
    },
  };
  applyInitialSchema(fakeDb);
  assert.ok(executed.length >= 7, 'Expected initial migration + additive ALTER TABLE guards');
  assert.match(executed[0], /CREATE TABLE IF NOT EXISTS users/);
});
