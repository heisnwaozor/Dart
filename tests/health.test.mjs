import test from 'node:test';
import assert from 'node:assert/strict';
import { createAppServer, checkReadiness } from '../server.js';

test('GET /health returns 200 OK with status ok', async () => {
  const server = createAppServer();
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  try {
    const { port } = server.address();
    const res = await fetch(`http://127.0.0.1:${port}/health`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.status, 'ok');
    assert.equal(typeof body.uptime, 'number');
  } finally {
    server.close();
  }
});

test('GET /ready returns 200 when database query succeeds', async () => {
  const server = createAppServer();
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  try {
    const { port } = server.address();
    const res = await fetch(`http://127.0.0.1:${port}/ready`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.status, 'ready');
    assert.equal(body.database, 'ok');
  } finally {
    server.close();
  }
});

test('GET /ready returns 503 when database is unreachable', async () => {
  const failingDb = () => {
    throw new Error('SQLITE_CANTOPEN');
  };
  assert.equal(checkReadiness(failingDb).ready, false);
  const server = createAppServer({ dbProvider: failingDb });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  try {
    const { port } = server.address();
    const res = await fetch(`http://127.0.0.1:${port}/ready`);
    assert.equal(res.status, 503);
    const body = await res.json();
    assert.equal(body.status, 'not_ready');
    assert.equal(body.database, 'unreachable');
  } finally {
    server.close();
  }
});
