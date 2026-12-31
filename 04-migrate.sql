-- Run this once on an EXISTING database that already ran an older schema.sql.
-- On a brand-new database just run schema.sql (it already includes these).
-- The Worker also adds these automatically and backfills unique IDs for old profiles.
ALTER TABLE users ADD COLUMN unique_id TEXT;
ALTER TABLE users ADD COLUMN plan TEXT DEFAULT 'free';
ALTER TABLE users ADD COLUMN premium_expires INTEGER;
-- Existing profiles receive a stable, human-friendly ID during this one-time migration.
-- The Worker also retries/backfills any rows missed by an interrupted migration.
UPDATE users SET unique_id='SH-' || printf('%08d', 10000000 + (rowid % 90000000)) WHERE unique_id IS NULL OR unique_id='';
CREATE UNIQUE INDEX IF NOT EXISTS idx_users_unique_id ON users(unique_id);
CREATE TABLE IF NOT EXISTS subscriptions (id TEXT PRIMARY KEY, uid TEXT NOT NULL, email TEXT NOT NULL, unique_id TEXT NOT NULL, amount INTEGER NOT NULL, duration_days INTEGER DEFAULT 365, bkash_number TEXT NOT NULL, transaction_id TEXT NOT NULL, status TEXT DEFAULT 'Pending', created_at TEXT DEFAULT (datetime('now')), reviewed_at TEXT);
CREATE INDEX IF NOT EXISTS idx_subscriptions_uid ON subscriptions(uid);
CREATE UNIQUE INDEX IF NOT EXISTS idx_subscriptions_transaction ON subscriptions(transaction_id);
CREATE TABLE IF NOT EXISTS view_tickets (id TEXT PRIMARY KEY, uid TEXT NOT NULL, post_id TEXT NOT NULL, expires INTEGER NOT NULL, used INTEGER DEFAULT 0, created_at TEXT DEFAULT (datetime('now')));
CREATE INDEX IF NOT EXISTS idx_view_tickets_uid ON view_tickets(uid);
CREATE TABLE IF NOT EXISTS premium_views (id TEXT PRIMARY KEY, uid TEXT NOT NULL, day TEXT NOT NULL, post_id TEXT NOT NULL, created_at TEXT DEFAULT (datetime('now')));
CREATE INDEX IF NOT EXISTS idx_premium_views_uid_day ON premium_views(uid, day);
