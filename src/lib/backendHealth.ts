export type BackendHealthStatus = 'online' | 'degraded';

export type DegradedReason =
  | 'server_error'
  | 'timeout'
  | 'network_error'
  | null;

export interface BackendHealthSnapshot {
  status: BackendHealthStatus;
  reason: DegradedReason;
  httpStatus: number | null;
  message: string | null;
  lastCheckedAt: string | null;
  lastOnlineAt: string | null;
  consecutiveFailures: number;
}

export interface ProbeOptions {
  baseUrl?: string;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
}

export function classifyBackendFailure(
  httpStatus: number | null,
  error?: unknown
): { degraded: boolean; reason: DegradedReason; message: string | null } {
  if (typeof httpStatus === 'number') {
    if (httpStatus >= 500) {
      return {
        degraded: true,
        reason: 'server_error',
        message: `Backend returned HTTP ${httpStatus}. Read-only cached view is active while service recovers.`
      };
    }
    return { degraded: false, reason: null, message: null };
  }

  const errName = error instanceof Error ? error.name : '';
  const errMsg = error instanceof Error ? error.message : String(error ?? '');
  if (errName === 'AbortError' || /timeout|aborted/i.test(errMsg)) {
    return {
      degraded: true,
      reason: 'timeout',
      message: 'Backend health check timed out. Browsing cached read-only state.'
    };
  }

  return {
    degraded: true,
    reason: 'network_error',
    message: 'Backend is temporarily unreachable. Browsing cached read-only state.'
  };
}

export async function probeBackendHealth(
  options: ProbeOptions = {}
): Promise<{ ok: boolean; httpStatus: number | null; reason: DegradedReason; message: string | null }> {
  const baseUrl = options.baseUrl ?? '';
  const timeoutMs = options.timeoutMs ?? 4000;
  const fetchImpl = options.fetchImpl ?? globalThis.fetch;

  if (typeof fetchImpl !== 'function') {
    return {
      ok: false,
      httpStatus: null,
      reason: 'network_error',
      message: 'Network client unavailable.'
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetchImpl(`${baseUrl}/api/status`, {
      method: 'GET',
      signal: controller.signal
    });
    const classified = classifyBackendFailure(res.status);
    if (classified.degraded) {
      return {
        ok: false,
        httpStatus: res.status,
        reason: classified.reason,
        message: classified.message
      };
    }
    return {
      ok: true,
      httpStatus: res.status,
      reason: null,
      message: null
    };
  } catch (err) {
    const classified = classifyBackendFailure(null, err);
    return {
      ok: false,
      httpStatus: null,
      reason: classified.reason,
      message: classified.message
    };
  } finally {
    clearTimeout(timer);
  }
}

type Listener = (snapshot: BackendHealthSnapshot) => void;

export class BackendHealthMonitor {
  private snapshot: BackendHealthSnapshot = {
    status: 'online',
    reason: null,
    httpStatus: null,
    message: null,
    lastCheckedAt: null,
    lastOnlineAt: null,
    consecutiveFailures: 0
  };

  private listeners = new Set<Listener>();
  private pollTimer: ReturnType<typeof setInterval> | null = null;

  public getSnapshot(): BackendHealthSnapshot {
    return { ...this.snapshot };
  }

  public isDegraded(): boolean {
    return this.snapshot.status === 'degraded';
  }

  public canMutate(): boolean {
    return this.snapshot.status === 'online';
  }

  public subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit(): void {
    const copy = this.getSnapshot();
    this.listeners.forEach(fn => {
      try {
        fn(copy);
      } catch {
        // Isolate subscriber errors so health updates never crash React trees
      }
    });
  }

  public markOnline(httpStatus: number | null = 200): BackendHealthSnapshot {
    const now = new Date().toISOString();
    this.snapshot = {
      status: 'online',
      reason: null,
      httpStatus,
      message: null,
      lastCheckedAt: now,
      lastOnlineAt: now,
      consecutiveFailures: 0
    };
    this.emit();
    return this.getSnapshot();
  }

  public markDegraded(
    reason: DegradedReason,
    httpStatus: number | null,
    message: string | null
  ): BackendHealthSnapshot {
    const now = new Date().toISOString();
    this.snapshot = {
      status: 'degraded',
      reason: reason ?? 'network_error',
      httpStatus,
      message: message || 'Backend is temporarily unavailable. Read-only cached mode is active.',
      lastCheckedAt: now,
      lastOnlineAt: this.snapshot.lastOnlineAt,
      consecutiveFailures: this.snapshot.consecutiveFailures + 1
    };
    this.emit();
    return this.getSnapshot();
  }

  public async checkNow(options: ProbeOptions = {}): Promise<BackendHealthSnapshot> {
    const probe = await probeBackendHealth(options);
    if (probe.ok) {
      return this.markOnline(probe.httpStatus);
    }
    return this.markDegraded(probe.reason, probe.httpStatus, probe.message);
  }

  public startPolling(intervalMs = 30000, options: ProbeOptions = {}): void {
    this.stopPolling();
    this.pollTimer = setInterval(() => {
      void this.checkNow(options);
    }, intervalMs);
  }

  public stopPolling(): void {
    if (this.pollTimer !== null) {
      clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
  }
}

export const backendHealthMonitor = new BackendHealthMonitor();
