/**
 * Sequential versioned SQL migration runner with forward (up) and rollback (down) support.
 */
export const MIGRATIONS = [
  {
    version: 1,
    name: '001_initial_schema',
    up: `
      CREATE TABLE IF NOT EXISTS schema_migrations (
        version INTEGER PRIMARY KEY,
        name TEXT NOT NULL,
        applied_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        email TEXT,
        wallet_address TEXT UNIQUE NOT NULL,
        provider TEXT NOT NULL,
        role TEXT DEFAULT 'voter',
        created_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS projects (
        id TEXT PRIMARY KEY,
        hackathon_id TEXT NOT NULL,
        name TEXT NOT NULL,
        tagline TEXT NOT NULL,
        description TEXT NOT NULL,
        submitted_by TEXT NOT NULL,
        public_votes_count INTEGER DEFAULT 0
      );
      CREATE TABLE IF NOT EXISTS votes (
        id TEXT PRIMARY KEY,
        project_id TEXT NOT NULL,
        voter_wallet TEXT UNIQUE NOT NULL,
        signature TEXT NOT NULL,
        voted_at TEXT NOT NULL
      );
    `,
    down: `
      DROP TABLE IF EXISTS votes;
      DROP TABLE IF EXISTS projects;
      DROP TABLE IF EXISTS users;
    `,
  },
  {
    version: 2,
    name: '002_leaderboard_and_audit_indexes',
    up: `
      CREATE INDEX IF NOT EXISTS idx_votes_project_voted_at ON votes (project_id, voted_at DESC);
      CREATE INDEX IF NOT EXISTS idx_projects_public_votes ON projects (public_votes_count DESC);
    `,
    down: `
      DROP INDEX IF EXISTS idx_votes_project_voted_at;
      DROP INDEX IF EXISTS idx_projects_public_votes;
    `,
  },
];

export function validateMigrationSequence(migrations = MIGRATIONS) {
  const seen = new Set();
  let prev = 0;
  for (const m of migrations) {
    if (!Number.isInteger(m.version) || m.version <= prev) {
      throw new Error(`Migration versions must be strictly increasing integers (found ${m.version} after ${prev})`);
    }
    if (seen.has(m.version)) {
      throw new Error(`Duplicate migration version: ${m.version}`);
    }
    if (!m.up?.trim() || !m.down?.trim()) {
      throw new Error(`Migration ${m.name} must define both up and down SQL`);
    }
    seen.add(m.version);
    prev = m.version;
  }
  return true;
}

export function planMigrations(appliedVersions, targetVersion = null, migrations = MIGRATIONS) {
  validateMigrationSequence(migrations);
  const appliedSet = new Set(appliedVersions);
  const maxVersion = targetVersion ?? migrations[migrations.length - 1].version;

  const up = migrations.filter((m) => m.version <= maxVersion && !appliedSet.has(m.version));
  const down = migrations
    .filter((m) => m.version > maxVersion && appliedSet.has(m.version))
    .sort((a, b) => b.version - a.version);

  return { up, down };
}

export function applyMigrations(executor, appliedVersions = [], targetVersion = null, migrations = MIGRATIONS) {
  const { up, down } = planMigrations(appliedVersions, targetVersion, migrations);
  const executed = [];

  for (const m of up) {
    executor(m.up, { direction: 'up', version: m.version, name: m.name });
    executed.push({ direction: 'up', version: m.version, name: m.name });
  }
  for (const m of down) {
    executor(m.down, { direction: 'down', version: m.version, name: m.name });
    executed.push({ direction: 'down', version: m.version, name: m.name });
  }
  return executed;
}
