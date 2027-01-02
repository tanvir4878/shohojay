-- ============================================================
--  FACTORY RESET — wipe EVERYTHING and start completely fresh.
--  Deletes all user accounts/profiles, content, banners, uploaded
--  images, view counters, withdrawals, subscriptions and settings,
--  then recreates the exact same empty schema the Worker expects.
--
--  Admin login is NOT affected: ADMIN_USER / ADMIN_PASS are Worker
--  secrets (Cloudflare dashboard), never stored in D1. After this
--  reset you keep logging in with the same admin ID/password.
--
--  How to run (pick one):
--   1) Cloudflare dashboard > Workers & Pages > shohojay-db (D1)
--      > Console: paste this whole file and Run.
--   2) wrangler d1 execute shohojay-db --remote --file=00-reset-all.sql
--
--  After running, the site behaves like a brand-new install:
--  the 10 built-in sample posts show until you add your own
--  content in Admin > Content (then your content replaces them).
--  (The Admin panel also has two reset buttons on the Overview
--  tab — same effect, no SQL needed: reset-users keeps content,
--  reset-all wipes everything like this file.)
-- ============================================================

DROP TABLE IF EXISTS premium_views;
DROP TABLE IF EXISTS view_tickets;
DROP TABLE IF EXISTS subscriptions;
DROP TABLE IF EXISTS withdrawals;
DROP TABLE IF EXISTS daily_views;
DROP TABLE IF EXISTS page_views;
DROP TABLE IF EXISTS post_views;
DROP TABLE IF EXISTS hero_banners;
DROP TABLE IF EXISTS posts;
DROP TABLE IF EXISTS uploads;
DROP TABLE IF EXISTS captcha_used;
DROP TABLE IF EXISTS login_fails;
DROP TABLE IF EXISTS reset_fails;
DROP TABLE IF EXISTS users;
DROP TABLE IF EXISTS site_settings;

CREATE TABLE users (id TEXT PRIMARY KEY, unique_id TEXT, email TEXT NOT NULL UNIQUE, password_hash TEXT NOT NULL, name TEXT, mobile TEXT, gender TEXT, birthday TEXT, age INTEGER, bkash TEXT DEFAULT '', balance INTEGER DEFAULT 0, total_earned INTEGER DEFAULT 0, total_views INTEGER DEFAULT 0, unclaimed_views INTEGER DEFAULT 0, banned INTEGER DEFAULT 0, avatar TEXT DEFAULT '', sec_question TEXT DEFAULT '', sec_answer TEXT DEFAULT '', plan TEXT DEFAULT 'free', premium_expires INTEGER, created_at TEXT DEFAULT (datetime('now')));
CREATE UNIQUE INDEX idx_users_mobile ON users(mobile) WHERE mobile IS NOT NULL AND mobile <> '';
CREATE UNIQUE INDEX idx_users_unique_id ON users(unique_id);
CREATE TABLE posts (id TEXT PRIMARY KEY, title TEXT NOT NULL, category TEXT NOT NULL, image TEXT DEFAULT '', content TEXT NOT NULL, created_at TEXT DEFAULT (datetime('now')));
CREATE TABLE post_views (post_id TEXT PRIMARY KEY, views INTEGER DEFAULT 0);
CREATE TABLE page_views (post_id TEXT PRIMARY KEY, views INTEGER DEFAULT 0);
CREATE TABLE daily_views (uid TEXT, day TEXT, post_id TEXT, PRIMARY KEY (uid, day, post_id));
CREATE TABLE hero_banners (id TEXT PRIMARY KEY, title TEXT NOT NULL, subtitle TEXT DEFAULT '', image TEXT DEFAULT '', mobile_image TEXT DEFAULT '', cta_label TEXT DEFAULT '', cta_target TEXT DEFAULT '', active INTEGER DEFAULT 1, ord INTEGER DEFAULT 0, created_at TEXT DEFAULT (datetime('now')));
CREATE TABLE withdrawals (id TEXT PRIMARY KEY, uid TEXT, email TEXT, amount INTEGER, bkash TEXT, status TEXT DEFAULT 'Pending', created_at TEXT DEFAULT (datetime('now')));
CREATE INDEX idx_wd_uid ON withdrawals(uid);
CREATE TABLE captcha_used (id TEXT PRIMARY KEY, exp INTEGER);
CREATE TABLE login_fails (email TEXT PRIMARY KEY, n INTEGER, ts INTEGER);
CREATE TABLE reset_fails (email TEXT PRIMARY KEY, n INTEGER, ts INTEGER);
CREATE TABLE uploads (id TEXT PRIMARY KEY, mime TEXT NOT NULL, data TEXT NOT NULL, created_at TEXT DEFAULT (datetime('now')));
CREATE TABLE subscriptions (id TEXT PRIMARY KEY, uid TEXT NOT NULL, email TEXT NOT NULL, unique_id TEXT NOT NULL, amount INTEGER NOT NULL, duration_days INTEGER DEFAULT 365, bkash_number TEXT NOT NULL, transaction_id TEXT NOT NULL, status TEXT DEFAULT 'Pending', created_at TEXT DEFAULT (datetime('now')), reviewed_at TEXT);
CREATE INDEX idx_subscriptions_uid ON subscriptions(uid);
CREATE UNIQUE INDEX idx_subscriptions_transaction ON subscriptions(transaction_id);
CREATE TABLE view_tickets (id TEXT PRIMARY KEY, uid TEXT NOT NULL, post_id TEXT NOT NULL, expires INTEGER NOT NULL, used INTEGER DEFAULT 0, created_at TEXT DEFAULT (datetime('now')));
CREATE INDEX idx_view_tickets_uid ON view_tickets(uid);
CREATE TABLE premium_views (id TEXT PRIMARY KEY, uid TEXT NOT NULL, day TEXT NOT NULL, post_id TEXT NOT NULL, created_at TEXT DEFAULT (datetime('now')));
CREATE INDEX idx_premium_views_uid_day ON premium_views(uid, day);
CREATE TABLE site_settings (key TEXT PRIMARY KEY, value TEXT DEFAULT '');
