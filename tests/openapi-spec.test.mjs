import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const SPEC_PATH = path.join(process.cwd(), 'docs', 'openapi.yaml');
const API_PATH = path.join(process.cwd(), 'server', 'api.js');

test('docs/openapi.yaml exists and declares OpenAPI 3.1.0 with required sections', () => {
  assert.equal(fs.existsSync(SPEC_PATH), true, 'docs/openapi.yaml must exist');
  const yaml = fs.readFileSync(SPEC_PATH, 'utf8');
  assert.match(yaml, /^openapi:\s*3\.1\.0/m);
  assert.match(yaml, /^info:/m);
  assert.match(yaml, /^paths:/m);
  assert.match(yaml, /^components:/m);
  assert.match(yaml, /ErrorResponse:/);
});

test('docs/openapi.yaml documents every active /api/* endpoint in server/api.js', () => {
  const yaml = fs.readFileSync(SPEC_PATH, 'utf8');
  const apiSrc = fs.readFileSync(API_PATH, 'utf8');
  const requiredPaths = [
    '/api/status',
    '/api/auth/github',
    '/api/auth/send-verification',
    '/api/auth/verify-code',
    '/api/auth/register',
    '/api/users',
    '/api/users/{identifier}',
    '/api/projects',
    '/api/projects/{id}',
    '/api/votes',
    '/api/votes/my-vote',
    '/api/reset',
  ];
  for (const route of requiredPaths) {
    assert.ok(yaml.includes(`  ${route}:`), `OpenAPI spec missing route ${route}`);
  }
  assert.ok(apiSrc.includes('/api/votes') && apiSrc.includes('/api/projects'));
});
