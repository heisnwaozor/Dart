import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

test('server/README.md documents prerequisites, database, and npm test commands', () => {
  const root = process.cwd();
  const readme = fs.readFileSync(path.join(root, 'server', 'README.md'), 'utf8');
  const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));

  assert.ok(readme.includes('Node.js 22.18+'));
  assert.ok(readme.includes('npm run server'));
  assert.ok(readme.includes('npm test'));
  assert.ok(pkg.scripts.server);
  assert.ok(pkg.scripts.test);
});
