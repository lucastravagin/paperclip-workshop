import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import * as schema from './schema.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

let _db: ReturnType<typeof drizzle<typeof schema>> | null = null;
let _sqlite: Database.Database | null = null;

export interface DbOptions {
  /** Path to the SQLite database file. Defaults to `data/portal.db` relative to project root. */
  dbPath?: string;
  /** Use in-memory database (for testing). */
  inMemory?: boolean;
}

/**
 * Initializes and returns the Drizzle database instance.
 * Creates the database file and tables if they don't exist.
 */
export function getDb(options: DbOptions = {}): ReturnType<typeof drizzle<typeof schema>> {
  if (_db) return _db;

  const projectRoot = path.resolve(__dirname, '..', '..');

  if (options.inMemory) {
    _sqlite = new Database(':memory:');
  } else {
    const dbPath = options.dbPath || path.join(projectRoot, 'data', 'portal.db');
    // Ensure the directory exists
    const dir = path.dirname(dbPath);
    fs.mkdirSync(dir, { recursive: true });
    _sqlite = new Database(dbPath);
  }

  // Enable WAL mode for better concurrent read performance
  _sqlite.pragma('journal_mode = WAL');
  _sqlite.pragma('foreign_keys = ON');

  _db = drizzle(_sqlite, { schema });

  return _db;
}

/**
 * Creates tables directly using SQL (for initial setup without migrations).
 */
export function createTables(db: ReturnType<typeof drizzle<typeof schema>>): void {
  const sqlite = getSqlite();
  if (!sqlite) return;

  sqlite.exec(`
    CREATE TABLE IF NOT EXISTS operators (
      id TEXT PRIMARY KEY,
      username TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      display_name TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS client_records (
      id TEXT PRIMARY KEY,
      paperclip_issue_id TEXT UNIQUE,
      name TEXT NOT NULL,
      sector TEXT,
      active_pipeline TEXT,
      pipeline_status TEXT NOT NULL DEFAULT 'pending',
      deliverable_count INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS pipeline_stages (
      id TEXT PRIMARY KEY,
      client_record_id TEXT NOT NULL REFERENCES client_records(id),
      pipeline_slug TEXT NOT NULL,
      stage_index INTEGER NOT NULL,
      skill_slug TEXT NOT NULL,
      agent_slug TEXT,
      status TEXT NOT NULL DEFAULT 'pending',
      paperclip_issue_id TEXT,
      completed_at INTEGER,
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS deliverables (
      id TEXT PRIMARY KEY,
      client_record_id TEXT NOT NULL REFERENCES client_records(id),
      type TEXT NOT NULL,
      label TEXT NOT NULL,
      file_name TEXT NOT NULL,
      storage_path TEXT NOT NULL,
      file_size INTEGER,
      mime_type TEXT NOT NULL,
      source TEXT NOT NULL DEFAULT 'paperclip',
      paperclip_comment_id TEXT,
      generated_at INTEGER NOT NULL,
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS share_links (
      id TEXT PRIMARY KEY,
      client_record_id TEXT NOT NULL REFERENCES client_records(id),
      token TEXT NOT NULL UNIQUE,
      allowed_types TEXT,
      chat_enabled INTEGER NOT NULL DEFAULT 1,
      expires_at INTEGER NOT NULL,
      revoked_at INTEGER,
      created_by TEXT NOT NULL REFERENCES operators(id),
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS share_link_accesses (
      id TEXT PRIMARY KEY,
      share_link_id TEXT NOT NULL REFERENCES share_links(id),
      accessed_at INTEGER NOT NULL,
      ip_address TEXT,
      user_agent TEXT
    );

    CREATE TABLE IF NOT EXISTS chat_sessions (
      id TEXT PRIMARY KEY,
      client_record_id TEXT NOT NULL REFERENCES client_records(id),
      actor_type TEXT NOT NULL,
      actor_id TEXT,
      message_count INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL,
      last_message_at INTEGER
    );

    CREATE TABLE IF NOT EXISTS chat_messages (
      id TEXT PRIMARY KEY,
      session_id TEXT NOT NULL REFERENCES chat_sessions(id),
      role TEXT NOT NULL,
      content TEXT NOT NULL,
      sources TEXT,
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS rag_chunks (
      id TEXT PRIMARY KEY,
      deliverable_id TEXT NOT NULL REFERENCES deliverables(id),
      client_record_id TEXT NOT NULL REFERENCES client_records(id),
      chunk_index INTEGER NOT NULL,
      content TEXT NOT NULL,
      token_count INTEGER NOT NULL,
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sync_metadata (
      id TEXT PRIMARY KEY DEFAULT 'singleton',
      last_sync_at INTEGER,
      last_sync_success INTEGER,
      last_sync_duration_ms INTEGER,
      last_sync_error TEXT
    );
  `);

  // Idempotent migration: add last_auto_generated_at column if missing
  try {
    sqlite.exec(`ALTER TABLE client_records ADD COLUMN last_auto_generated_at INTEGER`);
  } catch {
    // Column already exists — ignore
  }
}

/**
 * Returns the underlying better-sqlite3 Database instance.
 */
export function getSqlite(): Database.Database | null {
  return _sqlite;
}

/**
 * Closes the database connection. Used for cleanup in tests.
 */
export function closeDb(): void {
  if (_sqlite) {
    _sqlite.close();
    _sqlite = null;
    _db = null;
  }
}
