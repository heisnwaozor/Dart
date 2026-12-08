#!/usr/bin/env node
import { scanDirectory } from './malware-scan.mjs';

export function validateStatusPayload(payload) {
  if (!payload || typeof payload !== 'object') {
    return { ok: false, reason: 'Status payload is not an object' };
  }
  const stats = payload.stats ?? payload;
  const hasCounts =
    typeof stats.usersCount === 'number' &&
    typeof stats.projectsCount === 'number' &&
    typeof stats.votesCount === 'number';
  return hasCounts
    ? { ok: true, reason: null }
    : { ok: false, reason: 'Missing numeric usersCount/projectsCount/votesCount in /api/status' };
}

export function validateVotesExportPayload(payload) {
  const votes = Array.isArray(payload) ? payload : payload?.votes;
  if (!Array.isArray(votes)) {
    return { ok: false, count: 0, reason: 'Expected votes array in payload' };
  }
  for (const vote of votes) {
    if (!vote || typeof vote !== 'object' || !vote.projectId || !vote.voterWallet) {
      return { ok: false, count: votes.length, reason: 'Vote entry missing projectId or voterWallet' };
    }
  }
  return { ok: true, count: votes.length, reason: null };
}

export function buildChecklistReport(checks) {
  const passed = checks.filter(c => c.ok).length;
  const failed = checks.length - passed;
  return {
    ok: failed === 0,
    total: checks.length,
    passed,
    failed,
    checks
  };
}

export async function runLiveVerification(baseUrl, fetchImpl = globalThis.fetch) {
  const cleanUrl = String(baseUrl || '').replace(/\/$/, '');
  const checks = [];

  const sec = scanDirectory(process.cwd());
  checks.push({
    name: 'malware_security_scan',
    ok: sec.findings.length === 0,
    detail: `scanned=${sec.scannedFilesCount} findings=${sec.findings.length}`
  });

  if (cleanUrl && typeof fetchImpl === 'function') {
    try {
      const statusRes = await fetchImpl(`${cleanUrl}/api/status`);
      const statusJson = statusRes.ok ? await statusRes.json() : null;
      const v = validateStatusPayload(statusJson);
      checks.push({ name: 'api_status', ok: statusRes.ok && v.ok, detail: v.reason || `HTTP ${statusRes.status}` });
    } catch (err) {
      checks.push({ name: 'api_status', ok: false, detail: err instanceof Error ? err.message : String(err) });
    }

    try {
      const votesRes = await fetchImpl(`${cleanUrl}/api/votes`);
      const votesJson = votesRes.ok ? await votesRes.json() : null;
      const v = validateVotesExportPayload(votesJson);
      checks.push({ name: 'api_votes_export', ok: votesRes.ok && v.ok, detail: v.reason || `votes=${v.count}` });
    } catch (err) {
      checks.push({ name: 'api_votes_export', ok: false, detail: err instanceof Error ? err.message : String(err) });
    }
  }

  return buildChecklistReport(checks);
}

const isMain = process.argv[1] && process.argv[1].endsWith('verify-post-migration.mjs');
if (isMain) {
  const idx = process.argv.indexOf('--base-url');
  const baseUrl = idx >= 0 ? process.argv[idx + 1] : '';
  const report = await runLiveVerification(baseUrl);
  console.log(JSON.stringify(report, null, 2));
  if (!report.ok) process.exit(1);
}
