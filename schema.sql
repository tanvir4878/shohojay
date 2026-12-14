CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE, password_hash TEXT NOT NULL, name TEXT, mobile TEXT, gender TEXT, birthday TEXT, age INTEGER, bkash TEXT DEFAULT '', balance INTEGER DEFAULT 0, total_earned INTEGER DEFAULT 0, total_views INTEGER DEFAULT 0, unclaimed_views INTEGER DEFAULT 0, banned INTEGER DEFAULT 0, created_at TEXT DEFAULT (datetime('now')));
CREATE UNIQUE INDEX IF NOT EXISTS idx_users_mobile ON users(mobile);
CREATE TABLE IF NOT EXISTS posts (id TEXT PRIMARY KEY, title TEXT NOT NULL, category TEXT NOT NULL, image TEXT DEFAULT '', content TEXT NOT NULL, created_at TEXT DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS post_views (post_id TEXT PRIMARY KEY, views INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS daily_views (uid TEXT, day TEXT, post_id TEXT, PRIMARY KEY (uid, day, post_id));
CREATE TABLE IF NOT EXISTS withdrawals (id TEXT PRIMARY KEY, uid TEXT, email TEXT, amount INTEGER, bkash TEXT, status TEXT DEFAULT 'Pending', created_at TEXT DEFAULT (datetime('now')));
CREATE INDEX IF NOT EXISTS idx_wd_uid ON withdrawals(uid);
CREATE TABLE IF NOT EXISTS captcha_used (id TEXT PRIMARY KEY, exp INTEGER);
CREATE TABLE IF NOT EXISTS login_fails (email TEXT PRIMARY KEY, n INTEGER, ts INTEGER);
