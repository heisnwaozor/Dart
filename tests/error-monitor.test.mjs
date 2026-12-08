import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ErrorMonitor,
  sanitizeClientError,
  withErrorBoundary,
} from '../server/error-monitor.js';

test('ErrorMonitor captures stack trace and context while sanitizeClientError hides internals', () => {
  const logged = [];
  const monitor = new ErrorMonitor({
    service: 'dart-test',
    environment: 'test',
    alertWebhookUrl: '',
    logger: (rec) => logged.push(rec),
  });

  const err = new Error('SQLITE_BUSY: database is locked at /var/lib/dart.sqlite');
  const record = monitor.captureException(err, { method: 'POST', path: '/api/votes' });

  assert.equal(logged.length, 1);
  assert.ok(record.errorId.startsWith('err_'));
  assert.ok(record.stack.includes('SQLITE_BUSY'));
  assert.equal(record.context.method, 'POST');
  assert.equal(record.context.path, '/api/votes');

  const clientBody = sanitizeClientError(record.errorId, 500);
  assert.deepEqual(clientBody, {
    ok: false,
    error: 'Internal server error',
    errorId: record.errorId,
  });
  assert.ok(!JSON.stringify(clientBody).includes('SQLITE_BUSY'));
});

test('ErrorMonitor dispatches alert webhook when configured and isolates network errors', async () => {
  const sentPayloads = [];
  const monitor = new ErrorMonitor({
    alertWebhookUrl: 'https://alerts.example.test/ingest',
    logger: () => {},
    fetchImpl: async (url, init) => {
      sentPayloads.push({ url, body: JSON.parse(init.body) });
      return { ok: true, status: 202 };
    },
  });

  const rec = monitor.captureException(new Error('DB connection dropped'));
  const res = await monitor.dispatchAlert(rec);
  assert.equal(res.sent, true);
  assert.equal(res.status, 202);
  assert.ok(sentPayloads.length >= 1);

  const failingMonitor = new ErrorMonitor({
    alertWebhookUrl: 'https://down.example.test/ingest',
    logger: () => {},
    fetchImpl: async () => {
      throw new Error('ETIMEDOUT');
    },
  });
  const failRes = await failingMonitor.dispatchAlert(rec);
  assert.equal(failRes.sent, false);
  assert.ok(failRes.error.includes('ETIMEDOUT'));
});

test('withErrorBoundary catches unhandled route errors and returns sanitized 500 JSON', async () => {
  const logged = [];
  const monitor = new ErrorMonitor({
    alertWebhookUrl: '',
    logger: (rec) => logged.push(rec),
  });

  const wrapped = withErrorBoundary(async () => {
    throw new Error('Sensitive internal DB failure');
  }, monitor);

  const headers = {};
  let responseBody = '';
  const mockRes = {
    statusCode: 200,
    writableEnded: false,
    setHeader(k, v) {
      headers[k] = v;
    },
    end(payload) {
      responseBody = payload;
      this.writableEnded = true;
    },
  };

  const handled = await wrapped({ method: 'GET', url: '/api/projects' }, mockRes);
  assert.equal(handled, true);
  assert.equal(mockRes.statusCode, 500);
  assert.ok(headers['X-Error-Id'].startsWith('err_'));

  const parsed = JSON.parse(responseBody);
  assert.equal(parsed.ok, false);
  assert.equal(parsed.error, 'Internal server error');
  assert.ok(!responseBody.includes('Sensitive internal DB failure'));
  assert.equal(logged.length, 1);
  assert.ok(logged[0].message.includes('Sensitive internal DB failure'));
});
