-- Run only against a fresh disposable PostgreSQL instance; never production.
\set ON_ERROR_STOP on
CREATE ROLE anon NOLOGIN;
CREATE ROLE authenticated NOLOGIN;
CREATE ROLE service_role NOLOGIN BYPASSRLS;
CREATE SCHEMA auth;
CREATE TABLE auth.users(id uuid PRIMARY KEY);
\ir ../server/riot/storage-draft.sql
BEGIN;
INSERT INTO auth.users VALUES ('11111111-1111-4111-8111-111111111111'),('22222222-2222-4222-8222-222222222222');
DO $$
DECLARE r text; t text;
BEGIN
 FOR r IN SELECT unnest(ARRAY['anon','authenticated']) LOOP
  IF has_schema_privilege(r,'aim_riot_private','USAGE') THEN RAISE EXCEPTION 'schema exposed'; END IF;
  FOR t IN SELECT unnest(ARRAY['bindings','oauth_states','matches']) LOOP
   IF has_table_privilege(r,'aim_riot_private.'||t,'SELECT,INSERT,UPDATE,DELETE') THEN RAISE EXCEPTION 'table exposed'; END IF;
  END LOOP;
 END LOOP;
 IF (SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='aim_riot_private' AND c.relkind='r' AND c.relrowsecurity)<>3 THEN RAISE EXCEPTION 'RLS missing'; END IF;
END $$;
SET LOCAL ROLE service_role;
INSERT INTO aim_riot_private.bindings(user_id,puuid,region,consent_version) VALUES
 ('11111111-1111-4111-8111-111111111111','fictional-owner-number-one','eu','draft-v1'),
 ('22222222-2222-4222-8222-222222222222','fictional-owner-number-two','eu','draft-v1');
INSERT INTO aim_riot_private.oauth_states(state_digest,user_id,session_id) VALUES
 (decode(repeat('ab',32),'hex'),'11111111-1111-4111-8111-111111111111','33333333-3333-4333-8333-333333333333');
DO $$
DECLARE a bigint; b bigint; consumed integer;
BEGIN
 SELECT revision INTO a FROM aim_riot_private.bindings WHERE user_id='11111111-1111-4111-8111-111111111111';
 SELECT revision INTO b FROM aim_riot_private.bindings WHERE user_id='22222222-2222-4222-8222-222222222222';
 INSERT INTO aim_riot_private.matches(user_id,binding_revision,region,match_id,started_at,ended_at,map_id,agent_id,outcome,rounds_won,rounds_lost,rounds,kills,deaths,assists,combat_score)
 VALUES ('11111111-1111-4111-8111-111111111111',a,'eu','44444444-4444-4444-8444-444444444444',now()-interval '30 min',now(),'ascent','jett','win',13,10,23,20,16,5,5000);
 BEGIN
  INSERT INTO aim_riot_private.matches SELECT '22222222-2222-4222-8222-222222222222',a,region,match_id,started_at,ended_at,map_id,agent_id,queue,outcome,rounds_won,rounds_lost,rounds,kills,deaths,assists,combat_score,head_hits,body_hits,leg_hits,damage FROM aim_riot_private.matches;
  RAISE EXCEPTION 'cross-account revision accepted';
 EXCEPTION WHEN foreign_key_violation THEN NULL; END;
 BEGIN
  INSERT INTO aim_riot_private.matches SELECT * FROM aim_riot_private.matches;
  RAISE EXCEPTION 'duplicate accepted';
 EXCEPTION WHEN unique_violation THEN NULL; END;
 INSERT INTO aim_riot_private.matches SELECT '22222222-2222-4222-8222-222222222222',b,region,match_id,started_at,ended_at,map_id,agent_id,queue,outcome,rounds_won,rounds_lost,rounds,kills,deaths,assists,combat_score,head_hits,body_hits,leg_hits,damage FROM aim_riot_private.matches;
 IF (SELECT count(*) FROM aim_riot_private.matches)<>2 THEN RAISE EXCEPTION 'separate consenting histories lost'; END IF;
 DELETE FROM aim_riot_private.oauth_states WHERE state_digest=decode(repeat('ab',32),'hex') AND user_id='22222222-2222-4222-8222-222222222222' AND session_id='33333333-3333-4333-8333-333333333333' AND expires_at>now();
 GET DIAGNOSTICS consumed=ROW_COUNT;
 IF consumed<>0 THEN RAISE EXCEPTION 'wrong user consumed state'; END IF;
 DELETE FROM aim_riot_private.oauth_states WHERE state_digest=decode(repeat('ab',32),'hex') AND user_id='11111111-1111-4111-8111-111111111111' AND session_id='33333333-3333-4333-8333-333333333333' AND expires_at>now();
 GET DIAGNOSTICS consumed=ROW_COUNT;
 IF consumed<>1 THEN RAISE EXCEPTION 'state not consumed'; END IF;
 DELETE FROM aim_riot_private.oauth_states WHERE state_digest=decode(repeat('ab',32),'hex');
 GET DIAGNOSTICS consumed=ROW_COUNT;
 IF consumed<>0 THEN RAISE EXCEPTION 'state reused'; END IF;
 DELETE FROM aim_riot_private.bindings WHERE user_id='11111111-1111-4111-8111-111111111111';
 IF (SELECT count(*) FROM aim_riot_private.matches)<>1 THEN RAISE EXCEPTION 'unlink cascade failed'; END IF;
 INSERT INTO aim_riot_private.bindings(user_id,puuid,region,consent_version) VALUES ('11111111-1111-4111-8111-111111111111','fictional-owner-number-one','eu','draft-v1');
 IF (SELECT revision FROM aim_riot_private.bindings WHERE user_id='11111111-1111-4111-8111-111111111111')=a THEN RAISE EXCEPTION 'old revision reused'; END IF;
 BEGIN
  INSERT INTO aim_riot_private.matches SELECT '11111111-1111-4111-8111-111111111111',a,region,match_id,started_at,ended_at,map_id,agent_id,queue,outcome,rounds_won,rounds_lost,rounds,kills,deaths,assists,combat_score,head_hits,body_hits,leg_hits,damage FROM aim_riot_private.matches;
  RAISE EXCEPTION 'stale write accepted after relink';
 EXCEPTION WHEN foreign_key_violation THEN NULL; END;
END $$;
RESET ROLE;
DELETE FROM auth.users WHERE id='22222222-2222-4222-8222-222222222222';
DO $verify$ BEGIN
 IF EXISTS(SELECT 1 FROM aim_riot_private.matches) THEN RAISE EXCEPTION 'account deletion cascade failed'; END IF;
END $verify$;
ROLLBACK;
\echo 'Riot storage draft checks passed'
