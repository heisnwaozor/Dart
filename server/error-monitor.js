import crypto from 'node:crypto';

/**
 * Generates a short correlation ID for server-side error tracking.
 */
export function createErrorId() {
  return `err_${crypto.randomBytes(6).toString('hex')}`;
}

/**
 * Returns a safe, client-facing error envelope that never leaks stack traces or DB internals.
 */
export function sanitizeClientError(errorId, statusCode = 500) {
  return {
    ok: false,
    error: statusCode >= 500 ? 'Internal server error' : 'Request failed',
    errorId,
  };
}

/**
 * Centralized exception capture & optional webhook/DSN alerting for unhandled backend errors.
 */
export class ErrorMonitor {
  constructor(options = {}) {
    this.service = options.service || 'dart-backend';
    this.environment = options.environment || process.env.NODE_ENV || 'development';
    this.alertWebhookUrl =
      options.alertWebhookUrl ?? process.env.ERROR_ALERT_WEBHOOK_URL ?? process.env.SENTRY_DSN ?? '';
    this.fetchImpl = options.fetchImpl ?? globalThis.fetch;
    this.logger =
      options.logger ??
      ((record) => {
        console.error(JSON.stringify(record));
      });
    this.timeoutMs = options.timeoutMs ?? 4000;
    this.captured = [];
  }

  captureException(err, context = {}) {
    const errorId = context.errorId || createErrorId();
    const normalizedError = err instanceof Error ? err : new Error(String(err));

    const record = {
      level: 'error',
      event: 'unhandled_exception',
      service: this.service,
      environment: this.environment,
      errorId,
      timestamp: new Date().toISOString(),
      name: normalizedError.name,
      message: normalizedError.message,
      stack: normalizedError.stack || '',
      context: {
        method: context.method || null,
        path: context.path || null,
        component: context.component || 'http',
      },
    };

    this.captured.push(record);
    this.logger(record);

    if (this.alertWebhookUrl && typeof this.fetchImpl === 'function') {
      void this.dispatchAlert(record);
    }

    return record;
  }

  async dispatchAlert(record) {
    if (!this.alertWebhookUrl || typeof this.fetchImpl !== 'function') {
      return { sent: false, skipped: true };
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);

    try {
      const response = await this.fetchImpl(this.alertWebhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(record),
        signal: controller.signal,
      });
      return { sent: response.ok, status: response.status };
    } catch (alertErr) {
      return {
        sent: false,
        error: alertErr instanceof Error ? alertErr.message : String(alertErr),
      };
    } finally {
      clearTimeout(timer);
    }
  }
}

export const defaultErrorMonitor = new ErrorMonitor();

/**
 * Wraps an async HTTP request handler with global exception capture and sanitized 500 responses.
 */
export function withErrorBoundary(handler, monitor = defaultErrorMonitor) {
  return async (req, res) => {
    try {
      return await handler(req, res);
    } catch (err) {
      const record = monitor.captureException(err, {
        method: req?.method,
        path: req?.url,
        component: 'api-boundary',
      });

      if (!res.writableEnded) {
        res.statusCode = 500;
        res.setHeader('Content-Type', 'application/json');
        res.setHeader('X-Error-Id', record.errorId);
        res.end(JSON.stringify(sanitizeClientError(record.errorId, 500)));
      }
      return true;
    }
  };
}
