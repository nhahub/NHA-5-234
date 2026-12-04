import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';

const dbPath = path.resolve(process.env.DB_FILE || 'autodeployers.db');
fs.mkdirSync(path.dirname(dbPath), { recursive: true, mode: 0o700 });
export const db = new Database(dbPath);
try { fs.chmodSync(dbPath, 0o600); } catch { /* file permissions may be managed by the volume */ }

db.pragma('journal_mode = WAL');
db.pragma('synchronous = FULL');
db.pragma('foreign_keys = ON');
db.pragma('busy_timeout = 5000');
db.exec(`
CREATE TABLE IF NOT EXISTS deployments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  repo_url TEXT NOT NULL,
  environment TEXT NOT NULL,
  replicas INTEGER NOT NULL,
  app_port INTEGER NOT NULL DEFAULT 3000,
  node_port INTEGER,
  status TEXT NOT NULL DEFAULT 'queued',
  stage TEXT,
  app_url TEXT,
  logs TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  finished_at TEXT
);
CREATE TABLE IF NOT EXISTS actions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  deployment_id INTEGER NOT NULL,
  type TEXT NOT NULL,
  detail TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (deployment_id) REFERENCES deployments(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('admin', 'viewer')),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_deployments_status ON deployments(status);
CREATE INDEX IF NOT EXISTS idx_deployments_environment ON deployments(environment);
CREATE INDEX IF NOT EXISTS idx_actions_deployment ON actions(deployment_id);
`);

// Additive migration for databases created by the first release.
try { db.exec('ALTER TABLE deployments ADD COLUMN template TEXT'); } catch { /* column already exists */ }
