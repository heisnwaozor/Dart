import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

test('ApiStateBanner provides accessible loading skeletons and alert error banners with retry', () => {
  const src = read('src/components/ApiStateBanner.tsx');
  assert.match(src, /role="alert"/);
  assert.match(src, /aria-live="assertive"/);
  assert.match(src, /role="status"/);
  assert.match(src, /aria-busy="true"/);
  assert.match(src, /onRetry/);
});

test('ProjectGrid, Leaderboard, AuditExplorer, and VoteModal wire loading and error banners', () => {
  for (const rel of [
    'src/components/ProjectGrid.tsx',
    'src/components/Leaderboard.tsx',
    'src/components/AuditExplorer.tsx',
  ]) {
    const src = read(rel);
    assert.match(src, /InlineErrorBanner/, `${rel} missing InlineErrorBanner`);
    assert.match(src, /LoadingSkeletonGrid/, `${rel} missing LoadingSkeletonGrid`);
  }
  const vm = read('src/components/VoteModal.tsx');
  assert.match(vm, /InlineErrorBanner/);
  assert.match(vm, /onRetry=\{handleSign\}/);
});

test('App.tsx tracks isLoadingData, dataError, and retry sync handler', () => {
  const app = read('src/App.tsx');
  assert.match(app, /isLoadingData/);
  assert.match(app, /dataError/);
  assert.match(app, /onRetry=\{syncBackendData\}/);
});
