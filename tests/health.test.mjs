import test from 'node:test';
import assert from 'node:assert/strict';
import { buildHealthPayload } from '../server/health.js';

test('buildHealthPayload returns healthy status with non-negative uptime and ISO timestamp', () => {
  const start = Date.now() - 5000;
  const payload = buildHealthPayload(start);
  assert.equal(payload.ok, true);
  assert.equal(payload.service, 'dart-backend');
  assert.equal(payload.status, 'healthy');
  assert.ok(payload.uptimeSec >= 5);
  assert.ok(!Number.isNaN(Date.parse(payload.timestamp)));
});
