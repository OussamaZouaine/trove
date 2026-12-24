-- An editable AI allowance. Run BEFORE deploying the code that reads it; the
-- old build ignores both.
--
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f migrations/ai-allowance.sql
BEGIN;

ALTER TABLE "user" ADD COLUMN ai_daily_limit integer;

CREATE TABLE app_settings (
	key text PRIMARY KEY NOT NULL,
	value integer NOT NULL
);

COMMIT;
