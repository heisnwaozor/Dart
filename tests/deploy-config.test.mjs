import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { verifyVercelConfig } from '../scripts/verify-deploy-config.mjs';

test('docs/deployment.md covers Vercel, database pooling, OAuth callbacks, and CORS checklist', () => {
  const doc = fs.readFileSync(path.join(process.cwd(), 'docs', 'deployment.md'), 'utf8');
  assert.ok(doc.includes('Vercel'));
  assert.ok(doc.includes('CORS_ALLOWED_ORIGINS'));
  assert.ok(doc.includes('PgBouncer'));
  assert.ok(doc.includes('/oauth.html'));
});

test('verifyVercelConfig validates vercel.json preserves /api/* routes', () => {
  const result = verifyVercelConfig();
  assert.equal(result.ok, true, `Unexpected errors: ${result.errors.join(', ')}`);
  assert.equal(result.errors.length, 0);
});
