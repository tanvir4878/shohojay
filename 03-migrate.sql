-- RUN THIS ONLY on an EXISTING database that already ran an older schema.sql.
-- (Adds the security question/answer used by "forgot password".)
-- On a brand-new database just run schema.sql (it already includes these).
-- Note: the Worker also adds these automatically on startup, so this file is optional.
ALTER TABLE users ADD COLUMN sec_question TEXT DEFAULT '';
ALTER TABLE users ADD COLUMN sec_answer TEXT DEFAULT '';
CREATE TABLE IF NOT EXISTS reset_fails (email TEXT PRIMARY KEY, n INTEGER, ts INTEGER);
