-- DRAFT ONLY. Not a Supabase migration; do not apply to production before Riot approval.
-- Requires Supabase auth.users and its standard anon, authenticated and service_role roles.
-- Private schema must not be added to PostgREST exposed schemas.
BEGIN;
CREATE SCHEMA aim_riot_private;
REVOKE ALL ON SCHEMA aim_riot_private FROM PUBLIC, anon, authenticated, service_role;
GRANT USAGE ON SCHEMA aim_riot_private TO service_role;

-- A row is an active verified, consenting binding. Unlink deletes it; relink allocates a new revision.
-- The trusted RSO adapter alone may insert after official identity verification.
CREATE TABLE aim_riot_private.bindings (
 user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
 revision bigint GENERATED ALWAYS AS IDENTITY UNIQUE CHECK(revision BETWEEN 1 AND 9007199254740991),
 puuid text NOT NULL UNIQUE CHECK(puuid ~ '^[A-Za-z0-9_-]{20,128}$'),
 region text NOT NULL CHECK(region IN ('eu','na','ap','kr','br','latam')),
 consent_version text NOT NULL CHECK(length(consent_version) BETWEEN 1 AND 100),
 linked_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(user_id, revision, region)
);

-- Store the SHA-256 digest of high-entropy OAuth state, never the state itself or a Riot token.
-- Callback is not implemented. Future callback must check a verified AimRoutine session,
-- binding to that session, PKCE as required by Riot, and atomic one-use consumption.
CREATE TABLE aim_riot_private.oauth_states (
 state_digest bytea PRIMARY KEY CHECK(octet_length(state_digest)=32),
 user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
 session_id uuid NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 expires_at timestamptz NOT NULL DEFAULT (now()+interval '10 minutes'),
 CHECK(expires_at>created_at AND expires_at<=created_at+interval '10 minutes')
);
CREATE INDEX oauth_states_expiry_idx ON aim_riot_private.oauth_states(expires_at);
CREATE INDEX oauth_states_user_idx ON aim_riot_private.oauth_states(user_id);

-- Store only the underlying measurements from the shared v1 contract.
-- Ratios are derived in the trusted server, never taken from an unverified client.
CREATE TABLE aim_riot_private.matches (
 user_id uuid NOT NULL,
 binding_revision bigint NOT NULL,
 region text NOT NULL,
 match_id uuid NOT NULL,
 started_at timestamptz NOT NULL,
 ended_at timestamptz NOT NULL,
 map_id text NOT NULL CHECK(length(map_id) BETWEEN 1 AND 256),
 agent_id text NOT NULL CHECK(length(agent_id) BETWEEN 1 AND 256),
 queue text NOT NULL DEFAULT 'competitive' CHECK(queue='competitive'),
 outcome text CHECK(outcome IN ('win','loss','draw')),
 rounds_won integer NOT NULL CHECK(rounds_won BETWEEN 0 AND 100),
 rounds_lost integer NOT NULL CHECK(rounds_lost BETWEEN 0 AND 100),
 rounds integer NOT NULL CHECK(rounds BETWEEN 1 AND 100),
 kills integer NOT NULL CHECK(kills BETWEEN 0 AND 10000000),
 deaths integer NOT NULL CHECK(deaths BETWEEN 0 AND 10000000),
 assists integer NOT NULL CHECK(assists BETWEEN 0 AND 10000000),
 combat_score integer NOT NULL CHECK(combat_score BETWEEN 0 AND 10000000),
 head_hits integer CHECK(head_hits BETWEEN 0 AND 1000000000),
 body_hits integer CHECK(body_hits BETWEEN 0 AND 1000000000),
 leg_hits integer CHECK(leg_hits BETWEEN 0 AND 1000000000),
 damage integer CHECK(damage BETWEEN 0 AND 1000000000),
 PRIMARY KEY(user_id,region,match_id),
 FOREIGN KEY(user_id,binding_revision,region)
   REFERENCES aim_riot_private.bindings(user_id,revision,region) ON DELETE CASCADE,
 CHECK(ended_at>started_at AND ended_at<=started_at+interval '24 hours'),
 CHECK((head_hits IS NULL AND body_hits IS NULL AND leg_hits IS NULL AND damage IS NULL)
    OR (head_hits IS NOT NULL AND body_hits IS NOT NULL AND leg_hits IS NOT NULL AND damage IS NOT NULL))
);
CREATE INDEX matches_owner_recent_idx ON aim_riot_private.matches(user_id,ended_at DESC,match_id);
ALTER TABLE aim_riot_private.bindings ENABLE ROW LEVEL SECURITY;
ALTER TABLE aim_riot_private.oauth_states ENABLE ROW LEVEL SECURITY;
ALTER TABLE aim_riot_private.matches ENABLE ROW LEVEL SECURITY;
-- No user policies: browser and desktop roles have neither schema usage nor table privileges.
REVOKE ALL ON ALL TABLES IN SCHEMA aim_riot_private FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA aim_riot_private FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, INSERT, DELETE ON aim_riot_private.bindings TO service_role;
GRANT USAGE ON SEQUENCE aim_riot_private.bindings_revision_seq TO service_role;
GRANT SELECT, INSERT, DELETE ON aim_riot_private.oauth_states TO service_role;
GRANT SELECT, INSERT, DELETE ON aim_riot_private.matches TO service_role;
-- INSERT ... ON CONFLICT DO NOTHING for duplicate matches; no UPDATE grant.
-- OAuth state is consumed in a single DELETE ... RETURNING with user/session/digest/expiry predicates.
-- Unlink must delete BOTH binding and pending OAuth states in one transaction, after verifying user;
-- use per-user serialization for link/unlink/callback before shipping. No tokens persisted here.
COMMIT;
