-- Migration 001: Core Dart relational schema for users, projects, votes, hackathons, and judge_scores
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  pollar_user_id TEXT UNIQUE,
  name TEXT NOT NULL,
  display_name TEXT,
  email TEXT,
  avatar TEXT,
  wallet_address TEXT UNIQUE NOT NULL,
  stellar_wallet TEXT UNIQUE,
  chain TEXT NOT NULL DEFAULT 'stellar',
  provider TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'voter',
  created_at TEXT NOT NULL,
  last_seen TEXT
);

CREATE TABLE IF NOT EXISTS hackathons (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  slug TEXT UNIQUE NOT NULL,
  description TEXT,
  starts_at TEXT NOT NULL,
  ends_at TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS projects (
  id TEXT PRIMARY KEY,
  hackathon_id TEXT NOT NULL,
  name TEXT NOT NULL,
  tagline TEXT NOT NULL,
  description TEXT NOT NULL,
  long_description TEXT,
  repo_url TEXT NOT NULL,
  demo_url TEXT NOT NULL,
  video_url TEXT,
  contract_address TEXT,
  team_name TEXT NOT NULL,
  team_avatar TEXT,
  submitted_by TEXT NOT NULL,
  submitter_wallet TEXT,
  cover_image TEXT NOT NULL,
  tags TEXT NOT NULL,
  submitted_at TEXT NOT NULL,
  created_at TEXT,
  public_votes_count INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS votes (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  project_name TEXT NOT NULL,
  voter_wallet TEXT UNIQUE NOT NULL,
  voter_name TEXT NOT NULL,
  voter_avatar TEXT,
  voter_provider TEXT NOT NULL,
  score INTEGER NOT NULL DEFAULT 1,
  signed_message TEXT NOT NULL,
  signature TEXT NOT NULL,
  scheme TEXT NOT NULL,
  tx_hash TEXT NOT NULL,
  voted_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS judge_scores (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  judge_wallet TEXT NOT NULL,
  innovation INTEGER NOT NULL CHECK (innovation BETWEEN 0 AND 10),
  execution INTEGER NOT NULL CHECK (execution BETWEEN 0 AND 10),
  impact INTEGER NOT NULL CHECK (impact BETWEEN 0 AND 10),
  notes TEXT,
  scored_at TEXT NOT NULL,
  UNIQUE(project_id, judge_wallet)
);

CREATE INDEX IF NOT EXISTS idx_users_wallet ON users(wallet_address);
CREATE INDEX IF NOT EXISTS idx_users_pollar_id ON users(pollar_user_id);
CREATE INDEX IF NOT EXISTS idx_projects_hackathon ON projects(hackathon_id);
CREATE INDEX IF NOT EXISTS idx_projects_votes ON projects(public_votes_count DESC);
CREATE INDEX IF NOT EXISTS idx_votes_project ON votes(project_id);
CREATE INDEX IF NOT EXISTS idx_votes_voter ON votes(voter_wallet);
CREATE INDEX IF NOT EXISTS idx_judge_scores_project ON judge_scores(project_id);
