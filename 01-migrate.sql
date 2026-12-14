-- RUN THIS ONLY on an EXISTING database that already ran an older schema.sql.
-- On a brand-new database just run schema.sql (it already includes these).
ALTER TABLE users ADD COLUMN avatar TEXT DEFAULT '';
CREATE TABLE IF NOT EXISTS page_views (post_id TEXT PRIMARY KEY, views INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS hero_banners (id TEXT PRIMARY KEY, title TEXT NOT NULL, subtitle TEXT DEFAULT '', image TEXT DEFAULT '', cta_label TEXT DEFAULT '', cta_target TEXT DEFAULT '', active INTEGER DEFAULT 1, ord INTEGER DEFAULT 0, created_at TEXT DEFAULT (datetime('now')));
