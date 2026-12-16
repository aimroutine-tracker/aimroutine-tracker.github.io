# Riot API — private development and production release gates

Application 902695 (AimRoutine Tracker). This document is a technical preparation, not evidence of Riot approval.

## Private development probe

Use Python 3.9+ in a real terminal: `python scripts/riot-development-probe.py --region eu`.
The prompt is hidden. Enter the existing development key; never put it in a command-line argument, environment file, screenshot, ticket or repository. The diagnostic does not rotate keys.

Only two HTTPS GET routes on fixed official Riot hosts are probed:
- VAL-CONTENT-V1: /val/content/v1/contents?locale=fr-FR
- VAL-STATUS-V1: /val/status/v1/platform-data

Output is restricted to HTTP codes and counts; no raw payload, personal player data or key is printed. Redirects are rejected, timeouts bounded and 429 stops the probe. HTTP 403 can mean expired/invalid key or insufficient permissions; it does not establish which. A 200 on these routes does not authorize match history, RSO or public use of the development key. No automated scheduled calls.

## Public website

The interactive Riot review at riot-integration.html is a synthetic prototype. No Riot/RSO/HenrikDev calls are performed by the demo. The public allowlist excludes scripts and this runbook. Official public content catalog assets may be considered separately, respecting Riot's current asset rules. Do not fetch player records until approval.

## Proposed server boundary (not deployed)

- Keep existing AimRoutine authentication independent from Riot. RSO linking is a separate, optional consent flow.
- Production authorization and approved OAuth client configuration are prerequisites. Confirm Riot's permitted scopes, regions, redirect URI and client authentication before implementation. Do not assume refresh tokens or offline_access are approved.
- A server-side endpoint verifies the AimRoutine identity, creates a short-lived single-use OAuth state bound to that account and redirects to the approved Riot authorization endpoint. Callback verifies state and exchanges code server-side. Never expose Riot credentials or tokens to browsers/Windows.
- Retrieve identity through approved accounts/me; only retrieve authorized completed matches associated with the verified PUUID. No arbitrary player queries or pre-match scouting. Store minimal derived fields scoped to the owner, with deletion/revocation paths; restrict public sharing separately and document exactly what will become public, subject to Riot confirmation.
- Rate-limit per account and server, honor Retry-After, reject unapproved routes/regions, use bounded timeouts and redact logs. No automatic retries of failed credentials. Set an explicit disabled-by-default production feature gate.
- Web and Windows consume the same authorized, versioned post-match summaries via authenticated AimRoutine backend endpoints. Do not distribute any Riot key in either client. A real Windows source integration and two-account tests remain required.
- Before enabling: review current Riot policy and opt-in disclosure, confirm production and RSO approval, configure server secrets privately, validate callback and account ownership, test unlink/deletion and privacy, update legal documents, and confirm the user's approval to go live.

References:
https://developer.riotgames.com/docs/portal
https://developer.riotgames.com/docs/valorant
https://support-developer.riotgames.com/hc/en-us/articles/22897607341075-OAuth-Client-Documentation
