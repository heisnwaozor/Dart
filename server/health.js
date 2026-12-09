export function buildHealthPayload(startTimeMs = Date.now() - Math.floor(process.uptime() * 1000)) {
  const now = Date.now();
  return {
    ok: true,
    service: 'dart-backend',
    status: 'healthy',
    uptimeSec: Math.max(0, Math.floor((now - startTimeMs) / 1000)),
    timestamp: new Date(now).toISOString(),
  };
}
