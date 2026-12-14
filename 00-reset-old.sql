-- RUN THIS ONLY IF you already ran an older schema.sql in this database (it deletes old test data).
-- Skip it on a brand-new database.
DROP TABLE IF EXISTS users;
DROP TABLE IF EXISTS withdrawals;
DROP TABLE IF EXISTS daily_views;
DROP TABLE IF EXISTS post_views;
DROP TABLE IF EXISTS posts;
