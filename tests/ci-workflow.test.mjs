import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

test('CI workflow enforces malware scan, backend syntax, lint, typecheck, and build without suppressing failures', () => {
  const wfPath = path.join(process.cwd(), '.github/workflows/security-and-ci.yml');
  const content = fs.readFileSync(wfPath, 'utf8');
  assert.match(content, /npm run security:check/);
  assert.match(content, /npm test/);
  assert.match(content, /node --check server\/api\.js/);
  assert.match(content, /npm run lint/);
  assert.match(content, /npx tsc --noEmit/);
  assert.match(content, /npm run build/);
  // Lint step must block merge (no continue-on-error right after npm run lint)
  assert.doesNotMatch(content, /run: npm run lint\s+continue-on-error: true/);
});
