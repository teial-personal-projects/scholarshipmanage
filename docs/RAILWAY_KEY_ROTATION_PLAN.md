# ScholarshipManage Railway Key Rotation Plan

## Overview

This plan responds to Railway's October 20–22, 2026 security incident. Railway
reported unauthorized access to systems holding customer environment variables,
said that some values were decrypted, and advised customers who signed up before
October 21 to rotate sensitive variables stored on Railway. Railway cannot identify
every exposed value from the encrypted-variable query, so you treat every secret
that existed in Railway before the incident as compromised.

ScholarshipManage is a React/Vite frontend backed by one Express API on Railway,
Supabase for Auth and Postgres, Resend for transactional email and webhooks, Redis
for distributed rate limiting, and GitHub Actions for reminder jobs. The API reads
Supabase and Resend credentials in `api/src/config/index.ts:88`, Redis in
`api/src/config/redis.ts:7`, and `CRON_SECRET` in
`api/src/controllers/cron.controller.ts:11`. The browser reads only the public
Supabase URL and API key in `web/src/config/supabase.ts:3`.

The local environment audit compared value fingerprints, never plaintext. It found
that `CRON_SECRET`, `REDIS_URL`, and `RESEND_API_KEY` are identical in dev, local,
and production. `RESEND_WEBHOOK_SECRET` is identical in local and production.
Supabase dev/local and production are separate projects. Because shared secrets
cannot be revoked for one environment without breaking the others, you create and
install distinct replacement credentials everywhere before revoking the old shared
values.

## Guiding Rules

- Never print, paste into tickets, or commit a secret; inventory variable names only.
- Create separate dev and production credentials wherever the provider supports it.
- Install and verify a replacement before revoking its predecessor, except when
  active abuse requires immediate revocation.
- Update every consumer of a shared value in one coordinated cutover.
- Keep the frontend limited to publishable values; never put a Supabase secret key
  or Resend key in a `VITE_*` variable.
- Record the credential name, environment, operator, rotation time, verification,
  and revocation time, but not the value.
- Do not delete the old Redis service or permanently delete signing material until
  the replacement has passed production verification.

### Secrets Inventory

| Credential | Consumers and locations | Current relationship | Priority |
| --- | --- | --- | --- |
| `SUPABASE_SERVICE_ROLE_KEY` | Railway API; `api/.env.*`; helper scripts | Dev/local and production are separate | Critical: bypasses Row Level Security |
| `REDIS_URL` or `REDIS_PRIVATE_URL` | Railway API; `api/.env.*` | One value shared by dev, local, and production | High: rate-limit state and connection credential |
| `RESEND_API_KEY` | Railway API; `api/.env.*` | One value shared by dev, local, and production | High: can send mail as the verified domain |
| `RESEND_WEBHOOK_SECRET` | Railway API; Resend webhook; local and production files | Production value copied locally | High: authenticates public webhook events |
| `CRON_SECRET` | Railway API; GitHub Environment secret; `api/.env.*` | One value shared by dev, local, and production | High: authorizes reminder execution and email sends |
| `VITE_SUPABASE_ANON_KEY` | Frontend host/build; `web/.env.*` | Dev/local and production are separate | Migration item; public by design |
| `SUPABASE_URL`, `VITE_SUPABASE_URL` | API and frontend | Dev/local and production are separate | Identifier, not a secret |
| `DATABASE_URL` | Root/local tooling and dev API file | Not shown as a production variable locally | Critical if Railway contains it; includes database password |
| `OPENAI_API_KEY`, `GOOGLE_API_KEY` | Root `.env.local`; legacy finder docs/tooling | No active TypeScript runtime reference | Rotate only if Railway inventory contains them; otherwise audit separately |

The repository has no runtime `SUPABASE_JWT_SECRET`. Authentication calls
`supabase.auth.getUser(token)` (`api/src/middleware/auth.ts:44`), so do not add a
JWT secret to Railway. The Supabase work below migrates API keys and signing keys
through supported zero-downtime controls.

## [ ] Phase 0: Contain, Inventory, and Check for Abuse

**Goal:** Establish the exact exposure and preserve an auditable rotation record
without leaking more credentials.

**Primary learning focus:** Railway scope, provider activity, deployment topology

### 0.1 Secure Administrative Access

- [ ] 0.1.1 Sign back in to Railway, re-authenticate the Railway CLI, enable MFA if
  absent, and review workspace members. Railway revoked access tokens and rolled
  GitHub App installations during the response.
- [ ] 0.1.2 In GitHub, review **Settings → Applications → Installed GitHub Apps →
  Railway**, restrict repository access to ScholarshipManage, and review the
  organization/account security log from October 20 onward.
- [ ] 0.1.3 Confirm whether Railway sent a direct impact notice and save it with the
  incident record.

### 0.2 Inventory Railway Without Exposing Values

- [ ] 0.2.1 In Railway, inspect **ScholarshipManage project → each environment →
  API service → Variables**. Record variable names and whether each is project-,
  environment-, or service-scoped. Do not export values to a file or terminal log.
- [ ] 0.2.2 Add any sensitive variable not in the inventory above, especially
  `DATABASE_URL`, registry credentials, provider tokens, or a public Redis URL.
- [ ] 0.2.3 Confirm which frontend host builds `web/.env.production` and where its
  `VITE_SUPABASE_*` build variables live. The checked-in Railway configuration
  deploys only the API (`api/railway.json:3`).
- [ ] 0.2.4 Create an incident checklist with one row per credential and columns for
  new credential created, each consumer updated, verification passed, old
  credential revoked, and monitoring complete.

### 0.3 Check Provider Activity

- [ ] 0.3.1 In Supabase, review **Logs Explorer**, **Auth logs**, API usage, database
  activity, and organization audit logs from October 20 onward. Investigate unknown
  admin, Auth, export, or bulk-read activity.
- [ ] 0.3.2 In Resend, review **Emails**, **Logs**, **API Keys**, **Domains**, and
  **Webhooks** for unfamiliar sends, keys, endpoints, or volume from October 20 onward.
- [ ] 0.3.3 In Railway, review API deployment logs for unexpected cron requests,
  Redis authentication errors, Supabase failures, and unusual request volume.
- [ ] 0.3.4 In GitHub, confirm no unknown reminder workflow runs occurred and that
  `CRON_SECRET` exists only in the intended GitHub Environments.
- [ ] 0.3.5 If Railway contains OpenAI or Google keys, inspect their usage/billing
  dashboards immediately and move their rotation into Phase 1 or Phase 2.

### 0.4 Phase Completion Criteria

- [ ] 0.4.1 Every Railway variable and external consumer has an owner and rotation row.
- [ ] 0.4.2 Any suspected abuse is documented with timestamps and containment action.
- [ ] 0.4.3 No secret value appears in the incident record, shell history, or Git diff.

## [ ] Phase 1: Prepare Isolated Replacement Credentials

**Goal:** Create distinct replacements without invalidating a credential still used
by another environment.

**Primary learning focus:** Environment isolation, zero-downtime Supabase migration,
coordinated shared-secret replacement

### 1.1 Supabase Development Project

- [ ] 1.1.1 In **Supabase Dashboard → dev project → Project Settings → API Keys**,
  create a publishable key and a secret key named `scholarshipmanage-api-dev`.
- [ ] 1.1.2 Replace dev/local `VITE_SUPABASE_ANON_KEY` with the publishable key and
  dev/local `SUPABASE_SERVICE_ROLE_KEY` with the secret key. Keep variable names
  unchanged so the current Supabase clients continue to work.
- [ ] 1.1.3 Start the API and web app against dev. Verify sign-in, an authenticated
  API read, an authenticated write, and an admin-backed API operation.
- [ ] 1.1.4 In **Project Settings → JWT Keys**, migrate the legacy JWT secret to the
  signing-keys system and create an asymmetric standby key, preferably ES256. Rotate
  it into use only after the API-key checks pass.
- [ ] 1.1.5 Sign out and back in, then repeat the authenticated checks. The API's
  remote `getUser` verification should require no code change.
- [ ] 1.1.6 In **Project Settings → API Keys**, use last-used indicators to confirm the
  legacy anon and service-role keys are idle, then disable them. After normal access
  tokens have expired (Supabase recommends at least 1 hour 15 minutes for a one-hour
  token lifetime), revoke the previously used legacy signing key.

### 1.2 Create Dev-Specific Application Secrets

- [ ] 1.2.1 Generate a cryptographically random dev-only `CRON_SECRET` of at least
  32 bytes. Update `api/.env.dev`, `api/.env.local`, and the GitHub **dev** Environment
  secret. Do not revoke or overwrite production yet.
- [ ] 1.2.2 In **Resend → API Keys**, create a dev-specific key with the minimum
  required sending permission. Update `api/.env.dev` and `api/.env.local`.
- [ ] 1.2.3 In **Resend → Webhooks**, create a dev webhook endpoint targeting the dev
  `/api/webhooks/resend` URL if dev webhook testing is required, then place its new
  signing secret only in dev/local. Otherwise remove the production webhook secret
  from local and leave dev webhook delivery disabled.
- [ ] 1.2.4 Provision a dev Redis instance or a local Redis instance and update dev
  and local to stop using the production Redis credential.
- [ ] 1.2.5 If `DATABASE_URL`, OpenAI, or Google credentials are present in Railway
  dev, create dev-specific replacements at their provider portals and update every
  dev consumer before revocation.

### 1.3 Validate Development

- [ ] 1.3.1 Run `npm run type-check` and the API tests with
  `npm test --workspace=@scholarshipmanage/api`.
- [ ] 1.3.2 Verify `/health` returns 200, browser sign-in succeeds, and protected API
  requests return 2xx rather than 401.
- [ ] 1.3.3 Create and update a low-risk test application to exercise Supabase reads
  and writes.
- [ ] 1.3.4 Send a test collaboration invitation and confirm it appears in Resend.
  If a dev webhook exists, confirm a signed delivery event updates its invite record.
- [ ] 1.3.5 Manually dispatch the dev reminder workflow and confirm the API accepts
  the new de` and the workflow succeeds.
- [ ] 1.3.6 Confirm Redis-backed rate limiting connects without authentication errors.

### 1.4 Phase Completion Criteria

- [ ] 1.4.1 Dev and local no longer use production Redis, Resend, webhook, or cron
  credentials.
- [ ] 1.4.2 Dev sign-in, protected API access, email, webhook (if enabled), reminder
  dispatch, and Redis rate limiting all work with replacement credentials.
- [ ] 1.4.3 The dev Supabase legacy API keys are disabled and the legacy signing key
  is revoked after the chosen session-expiry window.

## [ ] Phase 2: Rotate Production

**Goal:** Replace every sensitive Railway credential in one controlled production
window and revoke the exposed values after verification.

**Primary learning focus:** Production cutover, dependency ordering, rollback safety

### 2.1 Prepare Production Credentials

- [ ] 2.1.1 In **Supabase Dashboard → production project → Project Settings → API
  Keys**, create a publishable key and a secret key named
  `scholarshipmanage-api-prod`. Do not disable legacy keys yet.
- [ ] 2.1.2 In **Project Settings → JWT Keys**, migrate to signing keys and create an
  asymmetric standby key. Do not rotate it into use until the new API keys are live.
- [ ] 2.1.3 In **Resend → API Keys**, create `scholarshipmanage-prod` with minimum
  sending permission. Keep the old shared API key active temporarily.
- [ ] 2.1.4 In **Resend → Webhooks**, create a replacement production webhook pointed
  at the same `/api/webhooks/resend` endpoint and capture the new signing secret.
  Keep the old webhook available until the replacement receives a valid event.
- [ ] 2.1.5 Generate a new production-only `CRON_SECRET` of at least 32 random bytes
  and stage the matching value in the GitHub **production** Environment secret.

### 2.2 Replace Railway Redis

- [ ] 2.2.1 Add a new Redis service in the production Railway environment. This app
  uses Redis only for distributed rate limiting, so replacement does not discard
  durable business data.
- [ ] 2.2.2 Remove any public TCP proxy and use Railway private networking. Set the
  API's `REDIS_PRIVATE_URL` or `REDIS_URL` as a Railway reference variable to the
  new service rather than copying the credential into multiple scopes.
- [ ] 2.2.3 Keep the old Redis service available but disconnected until production
  verification completes.

### 2.3 Apply and Deploy

- [ ] 2.3.1 In **Railway → production environment → API service → Variables**, update
  `SUPABASE_SERVICE_ROLE_KEY`, `RESEND_API_KEY`, `RESEND_WEBHOOK_SECRET`,
  `CRON_SECRET`, and the Redis reference. Rotate every additional sensitive variable
  discovered in Phase 0. Use sealed variables where available.
- [ ] 2.3.2 Update the production frontend host's `VITE_SUPABASE_ANON_KEY` with the
  new publishable key and trigger a clean frontend build/deploy.
- [ ] 2.3.3 Deploy the Railway API once with the complete variable set and confirm its
  configured `/health` check passes (`api/railway.json:7`).
- [ ] 2.3.4 Update `api/.env.production` and `web/.env.production` locally so the
  operational copies match production, while preserving their ignored/untracked
  status and restrictive filesystem permissions.
- [ ] 2.3.5 Rotate the Supabase asymmetric standby signing key into active use.
- [ ] 2.3.6 Enable the replacement Resend webhook and disable delivery to the old
  webhook after the new endpoint successfully verifies a signed event.

### 2.4 Verify Production

- [ ] 2.4.1 Confirm the live frontend loads, sign-in and sign-out work, and a protected
  API request succeeds.
- [ ] 2.4.2 Create and edit one controlled test application, then remove it if policy
  permits, proving API reads and writes through the new Supabase secret key.
- [ ] 2.4.3 Send one controlled invitation/reminder email and confirm Resend records
  normal delivery and the signed webhook updates the database.
- [ ] 2.4.4 Manually dispatch the production reminder workflow and confirm its request
  is accepted with the new GitHub/Railway `CRON_SECRET` pair.
- [ ] 2.4.5 Confirm Railway logs contain no Supabase 401, webhook signature, Redis
  authentication, or Resend API-key errors. Confirm rate limiting remains active.

### 2.5 Revoke Exposed Credentials

- [ ] 2.5.1 Revoke the old shared Resend API key and delete/disable the old Resend
  webhook after confirming no delivery attempts reach it.
- [ ] 2.5.2 The old shared `CRON_SECRET` has no provider-side revocation control;
  verify it is absent from every Railway scope, GitHub Environment, and local env file.
- [ ] 2.5.3 Delete the old Railway Redis service only after confirming the API uses
  the replacement private endpoint. Record that its transient rate-limit state is
  intentionally discarded.
- [ ] 2.5.4 In Supabase **Project Settings → API Keys**, confirm the legacy production
  anon and service-role keys show no use, then disable them.
- [ ] 2.5.5 After the selected access-token expiry window, revoke the legacy Supabase
  signing key. During confirmed active abuse, revoke sooner and accept forced sign-in.
- [ ] 2.5.6 Revoke or reset every additional Railway secret discovered in Phase 0,
  including a database password or dormant AI/search key.

### 2.6 Phase Completion Criteria

- [ ] 2.6.1 Production health, Auth, protected reads/writes, email, signed webhook,
  reminder workflow, and Redis-backed rate limiting work with new credentials.
- [ ] 2.6.2 No pre-incident secret remains valid or configured in Railway.
- [ ] 2.6.3 Dev and production use distinct credentials for every provider that
  supports multiple credentials.

## [ ] Phase 3: Monitor and Harden

**Goal:** Detect delayed misuse and prevent the next rotation from becoming a
multi-environment outage.

**Primary learning focus:** Post-incident monitoring, secret lifecycle, documentation

### 3.1 Monitor for 48 Hours

- [ ] 3.1.1 Monitor Supabase Auth/API/database logs for unexpected admin activity,
  access spikes, or persistent use of disabled legacy keys.
- [ ] 3.1.2 Monitor Resend volume, recipients, bounces, and webhook failures for
  unfamiliar behavior.
- [ ] 3.1.3 Monitor Railway deployment/application logs for authentication,
  connection, rate-limit, and webhook failures.
- [ ] 3.1.4 Monitor GitHub Actions reminder runs and security logs for unexpected use.
- [ ] 3.1.5 Review Railway's final incident report when published and reopen this plan
  if the confirmed exposure expands, including source-code or registry access.

### 3.2 Repository and Process Follow-Ups

- [ ] 3.2.1 Update `.env.example`, `api/.env.example`, `web/.env.example`, `README.md`,
  and deployment docs to call the current Supabase values publishable/secret API
  keys while retaining existing variable names for compatibility.
- [ ] 3.2.2 Correct `scripts/backup-db.sh`: it currently treats
  `SUPABASE_SERVICE_ROLE_KEY` as though it were a database password. Require a
  separately named database credential when backup tooling needs direct Postgres.
- [ ] 3.2.3 Add an operational runbook requiring separate dev/prod credentials,
  reference variables for managed services, least-privilege provider keys, and a
  rotation owner/date.
- [ ] 3.2.4 Decide whether ignored `.env.production` files should remain local. If
  retained, restrict permissions and use a password manager as the source of truth;
  otherwise remove them through a recoverable workflow after production is verified.
- [ ] 3.2.5 Remove obsolete OpenAI/Google variables and finder documentation if those
  historical workflows are no longer supported; otherwise isolate and rotate them.
- [ ] 3.2.6 Add a dated entry to the private incident record listing what was rotated,
  what was revoked, the verification evidence, and any provider support cases.

### 3.3 Phase Completion Criteria

- [ ] 3.3.1 Forty-eight hours of monitoring shows normal traffic and no use of retired
  credentials.
- [ ] 3.3.2 Documentation identifies every credential consumer and requires separate
  dev and production values.
- [ ] 3.3.3 The repository contains no plaintext production secret and `git status`
  shows no accidentally added environment file.

## Rollback Notes

- Before revocation, rollback means restoring the previous variable and redeploying.
- Supabase legacy API keys can be re-enabled if the new publishable/secret key causes
  an unexpected compatibility issue. Previously used signing keys can be moved back
  to standby and rotated into use; permanent deletion is not the rollback mechanism.
- Keep the old Redis service disconnected but intact until the new Redis connection
  and rate limiter have been observed in production.
- A Resend webhook cutover can temporarily deliver to both endpoints. Do not leave
  the old signing secret active after the new webhook is proven.
- Once a credential is revoked, do not restore it merely to simplify rollback;
  diagnose and repair the replacement path.

## Validation Commands

Run these without echoing environment values:

```bash
npm run type-check
npm test --workspace=@scholarshipmanage/api
npm test --workspace=@scholarshipmanage/web
npm run build
git status --short
```

## References

- [Railway: Security Disclosure, October 21, 2026](https://blog.railway.com/p/security-disclosure-wednesday-october-21st)
- [Railway: Preliminary Report on the October 21 Security Incident](https://blog.railway.com/p/preliminary-report-october-security-incident)
- [Railway: Private Networking](https://docs.railway.com/overview/advanced-concepts)
- [Supabase: API Keys](https://supabase.com/docs/guides/getting-started/api-keys)
- [Supabase: JWT Signing Keys](https://supabase.com/docs/guides/auth/signing-keys)
- [Supabase: Rotating Anon, Service, and JWT Secrets](https://supabase.com/kb/troubleshooting/rotating-anon-service-and-jwt-secrets-1Jq6yd)
- [Resend: Managing Webhooks via API](https://resend.com/changelog/managing-webhooks-via-api)
