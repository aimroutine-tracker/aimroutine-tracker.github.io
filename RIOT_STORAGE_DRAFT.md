# Riot private storage draft — NOT DEPLOYED

The SQL in server/riot/storage-draft.sql is a reviewable draft, deliberately **outside supabase/migrations** and the Pages allowlist. Do not execute it against the production project. No schema, auth setting, token or API credential has been changed.

## Design

- Three private tables: active verified RSO bindings (one per AimRoutine account and one per Riot PUUID), single-use OAuth state digests, and normalized completed competitive match measurements. A trusted server adapter must perform the real verification; inserting a binding is not itself proof of RSO.
- No access for anon or authenticated, no user policies, RLS enabled, limited service_role privileges; the service role bypasses RLS, so the future endpoint still needs verified user ownership and strict request validation. Do not expose the private schema through PostgREST.
- Immutable globally increasing binding revision and composite foreign key prevent writing old results to a relinked account. Match IDs are unique per owner and region, allowing two consenting participants to retain their own summaries of the same match.
- No opponent identities or raw payloads. Missing damage/hits remain NULL. No OAuth token storage: state digest is not a token. Future encryption/key management, token exchange and revocation depend on Riot's approved OAuth configuration.
- Unlink should transactionally delete the binding and outstanding OAuth states; match summaries cascade. Account deletion cascades via auth.users. Serialize link, unlink and callback per user and reject expired/replayed state. An authenticated callback, cleanup schedule, distributed quota adapter and deletion integration are still required.
- Do not use any of this to retrieve data before Riot authorization. No public profiles or public statistics in this draft.

## Verification

A dedicated GitHub Actions workflow runs tests/riot-storage-draft.sql against a disposable PostgreSQL 16 instance with simulated Supabase roles and users. It validates schema grants, RLS, ownership/revision constraints, deduplication, one-use state consumption, unlink and user deletion. This does not substitute for actual Supabase role and Data API tests, concurrency tests, security advisors or end-to-end RSO tests.

Before release, verify approved OAuth configuration and policies, create the migration with the Supabase CLI, validate on a separate test environment, run advisors, and only then consider a reviewed deployment. The existing public site and Windows sync remain untouched.

Reference: https://supabase.com/docs/guides/api/securing-your-api
