import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  MIGRATIONS,
  validateMigrationSequence,
  planMigrations,
  applyMigrations,
} from '../server/migrations.js';

test('docs/database-migrations.md documents backup, forward migration, and rollback steps', () => {
  const doc = fs.readFileSync(path.join(process.cwd(), 'docs', 'database-migrations.md'), 'utf8');
  assert.ok(doc.includes('Pre-Migration Backup Checklist'));
  assert.ok(doc.includes('Rollback Procedure'));
});

test('validateMigrationSequence passes for MIGRATIONS and rejects invalid sequences', () => {
  assert.equal(validateMigrationSequence(MIGRATIONS), true);
  assert.throws(
    () => validateMigrationSequence([{ version: 2, name: 'a', up: 'SELECT 1', down: '' }]),
    /must define both up and down SQL/
  );
  assert.throws(
    () => validateMigrationSequence([
      { version: 2, name: 'a', up: 'SELECT 1', down: 'SELECT 1' },
      { version: 1, name: 'b', up: 'SELECT 1', down: 'SELECT 1' },
    ]),
    /strictly increasing/
  );
});

test('applyMigrations runs up in ascending order and down rollbacks in descending order', () => {
  const log = [];
  const upExecuted = applyMigrations((sql, meta) => log.push({ sql, ...meta }), []);
  assert.deepEqual(upExecuted.map((x) => `${x.direction}:${x.version}`), ['up:1', 'up:2']);

  const downExecuted = applyMigrations((sql, meta) => log.push({ sql, ...meta }), [1, 2], 1);
  assert.deepEqual(downExecuted.map((x) => `${x.direction}:${x.version}`), ['down:2']);

  const noop = planMigrations([1, 2], 2);
  assert.equal(noop.up.length, 0);
  assert.equal(noop.down.length, 0);
});
