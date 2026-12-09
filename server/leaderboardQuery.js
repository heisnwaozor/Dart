/**
 * Covering/composite SQL indexes and optimized query builders for
 * sub-50ms leaderboard and vote audit lookups.
 */
export const LEADERBOARD_INDEX_STATEMENTS = [
  'CREATE INDEX IF NOT EXISTS idx_votes_project_voted_at ON votes (project_id, voted_at DESC);',
  'CREATE INDEX IF NOT EXISTS idx_projects_public_votes ON projects (public_votes_count DESC, submitted_at ASC);',
  'CREATE INDEX IF NOT EXISTS idx_votes_voted_at ON votes (voted_at DESC);',
  'CREATE INDEX IF NOT EXISTS idx_projects_hackathon_votes ON projects (hackathon_id, public_votes_count DESC);',
];

export const LEADERBOARD_QUERY_SQL = `
  SELECT
    p.id,
    p.hackathon_id,
    p.name,
    p.tagline,
    p.team_name,
    p.public_votes_count,
    p.submitted_at
  FROM projects p
  WHERE (? IS NULL OR p.hackathon_id = ?)
  ORDER BY p.public_votes_count DESC, p.submitted_at ASC
  LIMIT ? OFFSET ?;
`.trim();

export const PROJECT_AUDIT_VOTES_SQL = `
  SELECT id, project_id, voter_wallet, signature, scheme, tx_hash, voted_at
  FROM votes
  WHERE project_id = ?
  ORDER BY voted_at DESC
  LIMIT ? OFFSET ?;
`.trim();

export function applyPerformanceIndexes(db) {
  for (const stmt of LEADERBOARD_INDEX_STATEMENTS) {
    db.exec(stmt);
  }
  return LEADERBOARD_INDEX_STATEMENTS.length;
}

export function buildExplainQueryPlanSql(querySql) {
  return `EXPLAIN QUERY PLAN ${querySql}`;
}

export function usesIndexScan(planRows) {
  if (!Array.isArray(planRows) || planRows.length === 0) return false;
  const details = planRows.map((r) => String(r.detail || r.DETAIL || r)).join(' ');
  return /USING (COVERING )?INDEX/i.test(details) && !/SCAN (TABLE )?(projects|votes)\b/i.test(details);
}
