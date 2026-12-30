-- RUN THIS ONLY on an EXISTING database that already ran an older schema.sql.
-- (Adds the mobile hero banner image + the uploaded-image storage table.)
-- On a brand-new database just run schema.sql (it already includes these).
-- Note: the Worker also adds these automatically on startup, so this file is optional.
ALTER TABLE hero_banners ADD COLUMN mobile_image TEXT DEFAULT '';
CREATE TABLE IF NOT EXISTS uploads (id TEXT PRIMARY KEY, mime TEXT NOT NULL, data TEXT NOT NULL, created_at TEXT DEFAULT (datetime('now')));
