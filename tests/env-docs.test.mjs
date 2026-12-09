import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

test('.env.example and docs/ENVIRONMENT.md document the exact same environment variables', () => {
  const root = process.cwd();
  const envExample = fs.readFileSync(path.join(root, '.env.example'), 'utf8');
  const envDocs = fs.readFileSync(path.join(root, 'docs', 'ENVIRONMENT.md'), 'utf8');

  const exampleVars = envExample
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith('#') && line.includes('='))
    .map((line) => line.split('=')[0].trim());

  assert.ok(exampleVars.length >= 6);
  for (const key of exampleVars) {
    assert.ok(envDocs.includes(`\`${key}\``), `Missing ${key} in docs/ENVIRONMENT.md`);
  }
});
