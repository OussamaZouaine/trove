-- Step 2 of 2, run AFTER the new code is live: drops what only the old code
-- needed. From here on a row without an owner is an error, and URLs and
-- collection names are unique per person.
--
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f migrations/multi-user/2-contract.sql
BEGIN;

ALTER TABLE collections ALTER COLUMN user_id DROP DEFAULT;
ALTER TABLE bookmarks ALTER COLUMN user_id DROP DEFAULT;
ALTER TABLE api_tokens ALTER COLUMN user_id DROP DEFAULT;
ALTER TABLE dig_days ALTER COLUMN user_id DROP DEFAULT;

ALTER TABLE collections DROP CONSTRAINT collections_name_unique;
ALTER TABLE bookmarks DROP CONSTRAINT bookmarks_url_unique;

ALTER TABLE dig_days DROP CONSTRAINT dig_days_pkey;
ALTER TABLE dig_days ADD CONSTRAINT dig_days_user_id_day_pk PRIMARY KEY (user_id, day);

COMMIT;
