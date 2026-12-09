import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

test('src/lib/pollar.ts contains no localStorage project or vote persistence or mock fallbacks', () => {
  const src = fs.readFileSync(new URL('../src/lib/pollar.ts', import.meta.url), 'utf8');
  assert.doesNotMatch(src, /STORAGE_KEY_PROJECTS|pollar_hackathon_projects/);
  assert.doesNotMatch(src, /STORAGE_KEY_VOTES|pollar_hackathon_votes/);
  assert.doesNotMatch(src, /INITIAL_PROJECTS|INITIAL_PUBLIC_VOTES|mockData/);
  assert.doesNotMatch(src, /resetToDefaults/);
  assert.match(src, /DatabaseService\.getProjects\(\)/);
  assert.match(src, /DatabaseService\.getVotes\(\)/);
  assert.match(src, /DatabaseService\.createProject\(/);
  assert.match(src, /DatabaseService\.submitVote\(/);
});

test('src/App.tsx contains no Reset Demo button or handleResetData remnants', () => {
  const src = fs.readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8');
  assert.doesNotMatch(src, /Reset Demo/);
  assert.doesNotMatch(src, /handleResetData|resetToDefaults/);
});
