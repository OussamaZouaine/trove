-- Invites, roles and AI limits. Run BEFORE deploying the code that reads them;
-- the old build ignores all of it. It also makes the one existing account the
-- owner, which `drizzle-kit push` could not do.
--
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f migrations/multi-user/3-access.sql
BEGIN;

DO $$
BEGIN
	IF (SELECT count(*) FROM "user") <> 1 THEN
		RAISE EXCEPTION 'expected exactly one user';
	END IF;
END $$;

ALTER TABLE "user"
	ADD COLUMN role text NOT NULL DEFAULT 'member',
	ADD COLUMN blocked boolean NOT NULL DEFAULT false,
	ADD COLUMN ai_enabled boolean NOT NULL DEFAULT false,
	ADD COLUMN last_seen_at timestamp;

UPDATE "user" SET role = 'owner', ai_enabled = true;

CREATE TABLE invites (
	email text PRIMARY KEY NOT NULL,
	created_at timestamp NOT NULL DEFAULT now()
);

CREATE TABLE ai_usage (
	day text NOT NULL,
	count integer NOT NULL,
	user_id text NOT NULL,
	CONSTRAINT ai_usage_user_id_user_id_fk
		FOREIGN KEY (user_id) REFERENCES "user"(id) ON DELETE CASCADE
);
CREATE UNIQUE INDEX ai_usage_user_id_day_unique ON ai_usage (user_id, day);

COMMIT;
