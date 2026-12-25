import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { config } from './config.js';

export function openDb(path = config.databasePath) {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  db.exec(`
    PRAGMA busy_timeout = 5000;
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS preply_feed (
      profile TEXT PRIMARY KEY,
      checked_at INTEGER NOT NULL,
      snapshot TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT NOT NULL UNIQUE COLLATE NOCASE,
      name TEXT NOT NULL DEFAULT '',
      password_hash TEXT NOT NULL,
      email_verified_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS checkout_intents (
      user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      ids TEXT NOT NULL,
      lang TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      sent_at TEXT
    );
    CREATE TABLE IF NOT EXISTS event_reminders (
      user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
      session_id TEXT NOT NULL,
      PRIMARY KEY(user_id, session_id)
    );
    CREATE TABLE IF NOT EXISTS email_tokens (
      token_hash TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      purpose TEXT NOT NULL,             -- verify | reset
      expires_at TEXT NOT NULL,
      used_at TEXT
    );
    CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS orders (
      id TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id),
      product_id TEXT NOT NULL,
      product_name TEXT NOT NULL,
      amount_cents INTEGER NOT NULL,
      currency TEXT NOT NULL,
      provider TEXT NOT NULL,            -- stripe | paypal | usdt_bep20
      provider_ref TEXT,                 -- Stripe session id, PayPal order id, or USDT tx hash
      status TEXT NOT NULL DEFAULT 'pending', -- pending | awaiting_confirmation | paid | cancelled | failed
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      paid_at TEXT
    );
    CREATE INDEX IF NOT EXISTS orders_user ON orders(user_id);
    CREATE TABLE IF NOT EXISTS newsletter_subscribers (
      email TEXT PRIMARY KEY COLLATE NOCASE,
      name TEXT,
      source TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- Content edited in the back office. Missing rows fall back to the text and media in the code.
    CREATE TABLE IF NOT EXISTS site_texts (
      id TEXT PRIMARY KEY,
      en TEXT,
      ka TEXT,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS site_media (slot TEXT PRIMARY KEY, en TEXT, ka TEXT);
    CREATE TABLE IF NOT EXISTS media_files (
      name TEXT PRIMARY KEY,
      width INTEGER NOT NULL,
      height INTEGER NOT NULL,
      bytes INTEGER NOT NULL,
      label TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS site_settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS webinars (id TEXT PRIMARY KEY, data TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS learning_modules (id TEXT PRIMARY KEY, data TEXT NOT NULL);
    -- Private joining links. Never part of the public catalog.
    CREATE TABLE IF NOT EXISTS webinar_links (id TEXT PRIMARY KEY, meeting TEXT, telegram TEXT, materials TEXT);
    -- What people wrote in the owner's own form fields. The label is kept as it was asked.
    CREATE TABLE IF NOT EXISTS form_answers (
      kind TEXT NOT NULL CHECK (kind IN ('user', 'order')),
      owner_id TEXT NOT NULL,
      field TEXT NOT NULL,
      label TEXT NOT NULL,
      value TEXT NOT NULL,
      PRIMARY KEY (kind, owner_id, field)
    );
    CREATE TABLE IF NOT EXISTS admin_log (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT NOT NULL,
      area TEXT NOT NULL,
      item TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);
  const highlights = `CREATE TABLE IF NOT EXISTS event_highlights (
    event_id TEXT PRIMARY KEY NOT NULL,
    highlight TEXT NOT NULL CHECK (highlight IN ('none', 'popular', 'choice', 'new', 'bestseller', 'limited'))
  )`;
  // The initial preview database allowed only the first two badges.
  const previous = db.prepare("SELECT sql FROM sqlite_schema WHERE name = 'event_highlights'").get();
  if (previous?.sql.includes("IN ('none', 'popular', 'choice')")) {
    db.exec(`BEGIN IMMEDIATE;
      ALTER TABLE event_highlights RENAME TO event_highlights_legacy;
      ${highlights};
      INSERT INTO event_highlights SELECT event_id, highlight FROM event_highlights_legacy;
      DROP TABLE event_highlights_legacy;
      COMMIT;`);
  } else db.exec(highlights);
  return db;
}
