# AimRoutine VALORANT post-match contract v1 — draft, not deployed

The server-side library under `server/riot/` is deliberately outside GitHub Pages and outside the Supabase Edge Function entrypoints. It has no runnable production HTTP endpoint and requires approval plus trusted adapters. Tests use synthetic data only. No development or production key is included.

## Private server flow

1. Authenticate the AimRoutine user server-side, not from a client-supplied user ID. RSO must separately establish the PUUID and approved shard using Riot's verified identity flow.
2. Persist consent and a monotonically increasing revision in a server-owned binding. Read it for each request and invalidate it on unlink or account deletion. Bind short-lived single-use OAuth state to the user, and follow Riot's assigned OAuth configuration; OAuth callback/token handling is intentionally not implemented here.
3. Inject a shared atomic quota reservation service, with both account and app limits. Configure approved production credentials from private Supabase secrets only. All three gates (enabled, production approved, RSO approved) default off. A development key must not be used to serve public users. The gates are not proof of approval: server configuration and verified adapters are mandatory.
4. Only the bound shard and the bound PUUID's matchlist are allowed. A match ID must occur in that list before its detail is fetched. Only completed competitive matches are converted. No free-form URLs, player search, opponent scouting, public match queries or real-time data. Consent is checked again after each response; no automatic retry. 429 propagates a retry interval when the header is valid; the eventual shared limiter must persist the cooldown across workers.
5. The adapter returns the same contract to signed-in Windows and web users; do not merge it with training sessions. Storage, RLS, token lifecycle, distributed throttling, deletion and HTTP adapter remain to be implemented and integration-tested.

## JSON contract

One object with `format: "aimroutine-valorant-match-v1"`, `source: "riot"`, region, matchId, startedAt and endedAt (ISO UTC), queue ("competitive"), mapId, agentId, outcome (win/loss/draw/null), roundsWon, roundsLost, rounds, kills, deaths, assists, combatScore, headHits, bodyHits, legHits, damage, kd, acs, hsPercent and adr. Null means missing or undefined, not zero. No PUUID, player name, token, team roster, raw round events or location coordinates are exported.

K/D = total kills / total deaths; zero deaths yields null. ACS = combat score / rounds played. ADR = recorded damage / rounds with usable data. HS% = recorded head hits / all recorded head, body and leg hits. These are hit-zone metrics, not weapon-only precision. Damage data is available only when all expected round entries for this player pass validation. Win rate = wins / known outcomes, draws included in denominator. Aggregation deduplicates region + match ID, weights by raw counts and reports coverage. The consumer must keep each user's dataset isolated and filter queue/date before aggregating. No hidden MMR or invented ranks.

## Remaining release gates

- Actual production authorization and RSO client instructions (including required opt-in disclaimer and exact public/private visibility policy).
- Confirm the response schema, metric semantics and allowed shards with live authorized Riot responses. Current parsing is a conservative draft based on documented routes and published schema references, not a live contract guarantee. Unsupported queues or incomplete records fail safely.
- Implement secure Supabase bindings, rate limits and data deletion, then verify two-account isolation, revocation races and account deletion. Do not enable a shared/public profile or aggregate data endpoint without Riot review.
- Obtain and adapt Windows application source. This document and server module do not themselves synchronize the desktop app.
- Current demo remains fictional and is not connected to this module.

Official docs: https://developer.riotgames.com/docs/valorant and https://developer.riotgames.com/apis .
Schema cross-check: https://pulsefire.ianhco.dev/reference/schemas/riot-api-schema/ (secondary; verify against Riot before production).
Supabase server secrets/auth: https://supabase.com/docs/guides/functions/secrets and https://supabase.com/docs/guides/functions/auth .
