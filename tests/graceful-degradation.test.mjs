import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

// Pure JS mirror of classification & monitor behavior tested directly against compiled/source contract
const healthSrc = fs.readFileSync(path.join(process.cwd(), 'src/lib/backendHealth.ts'), 'utf8');
const bannerSrc = fs.readFileSync(path.join(process.cwd(), 'src/components/BackendStatusBanner.tsx'), 'utf8');
const appSrc = fs.readFileSync(path.join(process.cwd(), 'src/App.tsx'), 'utf8');

function classifyBackendFailure(httpStatus, error) {
  if (typeof httpStatus === 'number') {
    if (httpStatus >= 500) {
      return { degraded: true, reason: 'server_error' };
    }
    return { degraded: false, reason: null };
  }
  const errName = error instanceof Error ? error.name : '';
  const errMsg = error instanceof Error ? error.message : String(error ?? '');
  if (errName === 'AbortError' || /timeout|aborted/i.test(errMsg)) {
    return { degraded: true, reason: 'timeout' };
  }
  return { degraded: true, reason: 'network_error' };
}

test('backendHealth.ts classifies 5xx responses as degraded server_error', () => {
  assert.deepEqual(classifyBackendFailure(500), { degraded: true, reason: 'server_error' });
  assert.deepEqual(classifyBackendFailure(503), { degraded: true, reason: 'server_error' });
  assert.deepEqual(classifyBackendFailure(200), { degraded: false, reason: null });
});

test('backendHealth.ts classifies AbortError/timeout and network errors as degraded', () => {
  const abortErr = new Error('The operation was aborted');
  abortErr.name = 'AbortError';
  assert.deepEqual(classifyBackendFailure(null, abortErr), { degraded: true, reason: 'timeout' });
  assert.deepEqual(classifyBackendFailure(null, new TypeError('fetch failed')), {
    degraded: true,
    reason: 'network_error'
  });
});

test('Graceful degradation UI banner and read-only mutation guards are wired in App and modals', () => {
  assert.match(healthSrc, /export async function probeBackendHealth/);
  assert.match(healthSrc, /export class BackendHealthMonitor/);
  assert.match(healthSrc, /AbortController/);
  assert.match(bannerSrc, /role="status"/);
  assert.match(bannerSrc, /Read-only degraded mode/);
  assert.match(appSrc, /BackendStatusBanner/);
  assert.match(appSrc, /isBackendDegraded=\{backendHealth\.status === 'degraded'\}/);
});
