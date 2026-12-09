import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  DEFAULT_DATA_MODE,
  resolveDataMode,
  getDataMode,
  isApiMode,
  isDemoMode,
  createDataProvider,
} from '../src/lib/dataModeCore.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

test('resolveDataMode normalizes api and demo values and defaults safely to demo', () => {
  assert.equal(DEFAULT_DATA_MODE, 'demo');
  assert.equal(resolveDataMode('api'), 'api');
  assert.equal(resolveDataMode(' API '), 'api');
  assert.equal(resolveDataMode('demo'), 'demo');
  assert.equal(resolveDataMode('DEMO'), 'demo');
  assert.equal(resolveDataMode(undefined), 'demo');
  assert.equal(resolveDataMode(null), 'demo');
  assert.equal(resolveDataMode(''), 'demo');
  assert.equal(resolveDataMode('invalid-mode'), 'demo');
});

test('getDataMode / isApiMode / isDemoMode respect VITE_DATA_MODE env flag', () => {
  assert.equal(getDataMode({ VITE_DATA_MODE: 'api' }), 'api');
  assert.equal(isApiMode({ VITE_DATA_MODE: 'api' }), true);
  assert.equal(isDemoMode({ VITE_DATA_MODE: 'api' }), false);

  assert.equal(getDataMode({ VITE_DATA_MODE: 'demo' }), 'demo');
  assert.equal(isApiMode({ VITE_DATA_MODE: 'demo' }), false);
  assert.equal(isDemoMode({ VITE_DATA_MODE: 'demo' }), true);

  assert.equal(getDataMode({}), 'demo');
});

test('demo data provider handles reads/writes locally without calling backend API', async () => {
  let localProjects = [{ id: 'p1', name: 'Demo Project' }];
  let localVotes = [];
  let apiCalls = 0;

  const deps = {
    demo: {
      getProjects: () => [...localProjects],
      saveProjects: next => { localProjects = [...next]; },
      getVotes: () => [...localVotes],
      saveVotes: next => { localVotes = [...next]; },
      resetDefaults: () => {
        localProjects = [{ id: 'p1', name: 'Demo Project' }];
        localVotes = [];
      },
    },
    api: {
      getProjects: async () => { apiCalls++; return []; },
      createProject: async p => { apiCalls++; return p; },
      getVotes: async () => { apiCalls++; return []; },
      submitVote: async v => { apiCalls++; return v; },
      registerUser: async u => { apiCalls++; return u; },
      resetDatabase: async () => { apiCalls++; },
    },
  };

  const provider = createDataProvider('demo', deps);
  assert.equal(provider.mode, 'demo');

  const initial = await provider.getProjects();
  assert.equal(initial.length, 1);

  await provider.createProject({ id: 'p2', name: 'New Demo Project' });
  assert.equal((await provider.getProjects()).length, 2);

  await provider.submitVote({ id: 'v1', voterWallet: 'GABC', projectId: 'p2' });
  assert.equal((await provider.getVotes()).length, 1);

  await provider.registerUser({ id: 'u1', name: 'Alice' });
  await provider.reset();
  assert.equal((await provider.getProjects()).length, 1);
  assert.equal((await provider.getVotes()).length, 0);
  assert.equal(apiCalls, 0, 'Demo mode must not invoke backend API adapter');
});

test('api data provider routes all reads and writes through backend API adapter', async () => {
  const calls = [];
  const remoteProjects = [{ id: 'api_p1', name: 'API Project' }];
  const remoteVotes = [{ id: 'api_v1', voterWallet: 'GXYZ', projectId: 'api_p1' }];

  const deps = {
    demo: {
      getProjects: () => { throw new Error('demo.getProjects should not be called in api mode'); },
      saveProjects: () => { throw new Error('demo.saveProjects should not be called in api mode'); },
      getVotes: () => { throw new Error('demo.getVotes should not be called in api mode'); },
      saveVotes: () => { throw new Error('demo.saveVotes should not be called in api mode'); },
      resetDefaults: () => { throw new Error('demo.resetDefaults should not be called in api mode'); },
    },
    api: {
      getProjects: async () => { calls.push('getProjects'); return remoteProjects; },
      createProject: async p => { calls.push('createProject'); return { ...p, id: 'saved_p' }; },
      getVotes: async () => { calls.push('getVotes'); return remoteVotes; },
      submitVote: async v => { calls.push('submitVote'); return { ...v, id: 'saved_v' }; },
      registerUser: async u => { calls.push('registerUser'); return u; },
      resetDatabase: async () => { calls.push('resetDatabase'); },
    },
  };

  const provider = createDataProvider('api', deps);
  assert.equal(provider.mode, 'api');

  const projects = await provider.getProjects();
  assert.deepEqual(projects, remoteProjects);

  const created = await provider.createProject({ id: 'tmp', name: 'Backend Project' });
  assert.equal(created.id, 'saved_p');

  const votes = await provider.getVotes();
  assert.deepEqual(votes, remoteVotes);

  const vote = await provider.submitVote({ id: 'tmp_v', voterWallet: 'GXYZ', projectId: 'saved_p' });
  assert.equal(vote.id, 'saved_v');

  await provider.registerUser({ id: 'u2', name: 'Bob' });
  await provider.reset();

  assert.deepEqual(calls, [
    'getProjects',
    'createProject',
    'getVotes',
    'submitVote',
    'registerUser',
    'resetDatabase',
  ]);
});

test('.env.example documents VITE_DATA_MODE and pollar.ts routes through dataMode', () => {
  const envExample = fs.readFileSync(path.join(ROOT, '.env.example'), 'utf8');
  assert.match(envExample, /VITE_DATA_MODE=/);

  const pollarSrc = fs.readFileSync(path.join(ROOT, 'src', 'lib', 'pollar.ts'), 'utf8');
  assert.match(pollarSrc, /createDataProvider/);
  assert.match(pollarSrc, /isApiMode/);
});
