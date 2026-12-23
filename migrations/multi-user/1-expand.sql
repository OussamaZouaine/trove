-- Step 1 of 2, run BEFORE deploying the code that filters by owner.
-- Adds `user_id` to every app table and gives all existing rows to the one
-- account. The column keeps that account as its DEFAULT so the old code, which
-- never writes `user_id`, keeps working until the new build is live.
--
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f migrations/multi-user/1-expand.sql
BEGIN;

DO $$
DECLARE
	owner text;
	t text;
BEGIN
	-- Refuse to guess who owns the existing rows.
	IF (SELECT count(*) FROM "user") <> 1 THEN
		RAISE EXCEPTION 'expected exactly one user';
	END IF;
	SELECT id INTO owner FROM "user";

	FOREACH t IN ARRAY ARRAY['collections', 'bookmarks', 'api_tokens', 'dig_days'] LOOP
		-- A constant default also fills the existing rows.
		EXECUTE format('ALTER TABLE %I ADD COLUMN user_id text NOT NULL DEFAULT %L', t, owner);
		EXECUTE format(
			'ALTER TABLE %I ADD CONSTRAINT %I FOREIGN KEY (user_id) REFERENCES "user"(id) ON DELETE CASCADE',
			t, t || '_user_id_user_id_fk');
	END LOOP;
END $$;

-- The new code's `ON CONFLICT (user_id, ...)` needs these before it deploys.
CREATE UNIQUE INDEX collections_user_id_name_unique ON collections (user_id, name);
CREATE UNIQUE INDEX bookmarks_user_id_url_unique ON bookmarks (user_id, url);
CREATE UNIQUE INDEX dig_days_user_id_day_unique ON dig_days (user_id, day);
CREATE INDEX bookmarks_user_id_id_idx ON bookmarks (user_id, id);
CREATE INDEX bookmarks_user_id_collection_id_idx ON bookmarks (user_id, collection_id);
CREATE INDEX api_tokens_user_id_idx ON api_tokens (user_id);

COMMIT;
