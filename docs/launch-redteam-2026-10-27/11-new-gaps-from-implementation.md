# New gaps reported by implementation agents (to add to register at integration)

## From B06
- research-svc `GET /api/research/cohorts`: per-tenant functioning-level counts, no small-cell suppression, no consent filter (re-identification).
- research export `enrolledAt` exact timestamp (re-identification aid); coarsen to month.
- data-governance internal consents route trusts body actorId/actorRole/tenantId from any shared-token holder; null tenant when omitted.

## From B02
- `resolveLearnerAccess` (packages/db) ignores `learner_access_grants.expires_at`: expired ACCEPTED grants pass everywhere.
- engagement `GET /api/engagement/challenges/:challengeId` no access check; returns participant ids and scores.
- engagement `GET /api/engagement/leaderboard/:scope`: `class` accepts any classroom id; `global` returns learner ids + XP across tenants.
- engagement/assessment PLATFORM_ADMIN and SERVICE access unaudited, no reason.
- engagement audit rows mostly null user_id.
- assessment `/:id/complete` on completed attempt overwrites completedAt/domainScores.
- Environment: data-governance-svc vitest needs `pnpm --filter @aivo/audit-svc build` (not in packages build).

## From B04
- comms `/api/comms/email/batch` open to PLATFORM_ADMIN + DISTRICT_ADMIN with raw html, 500 recipients (district-admin relay). -> B05 item 7
- identity-svc → comms `/api/comms/internal/mfa-recovery-used` route missing (silent 404). -> B05 item 8
- status-page-svc → comms `/api/comms/alerts/admin` missing: service-down alerts never send (P1 ops). -> B05 item 9
- public help-center form: anyone can trigger AIVO mail to any address (escaped, 5/h cap); CAPTCHA/confirmation needed.

## From B21
- CCSS serving rights inconsistent: per-file/README say CC BY 3.0 US; source card us-ccss-csp-api-2010 says wrapper license cannot relicense statements (HOLD_RIGHTS_UNCLEAR), no human decision; RIGHTS_REGISTER excludes CCSS from training. Human rights decision needed (P1, blocks served grounding).
- Re-measure must use provider references (CCSS only, assetDigest recorded); eval used 34 Wikipedia + 385 CCSS.
- New cells cannot be evaluated: provider returns no references for matrix-unsupported cells; eval lane needs its own loader / eval-only path.
- 12 of 14 tutor subjects have NO rights-cleared standards text (NGSS, C3, CSTA, CASEL, NCAS, SHAPE, ACTFL, ... HOLD or REJECTED). STRATEGIC: AIVO-authored skill descriptions and content-pack text (AIVO-owned) could serve as grounding references for every subject; needs a governance decision + eval.

## From coverage measurement (09-coverage-reality.md)
- P0/P1: goal card shows grade objective, lesson underneath teaches something else, in 182/196 tutor x grade cells; nothing tells the parent.
- P1: lesson selection ignores grade (objective match → else mastery-derived band); same first lesson PreK-12; ≤4 distinct lessons per tutor.
- P2: Harmony subject maps to no skill graph; grade normalizer rejects PRE_K; tutor-svc exact-string band matching, 11 seed packs unused; AI cell matches only approved-CCSS-profile learners; 52/196 serves fail reading level, served anyway.
- P3: 5 Nova interactive scenes have no mobile version (no credit on phones).
- Baseline: only math+reading guaranteed K-12; 9 tutors have zero baseline items; 309/321 items provisional difficulty.

## From B13
- Cross-tenant LTI platform takeover via registerPlatform upsert — FIXED by lead (409 lti.platform_tenant_conflict + live-PG test).
- `${lineitem_url}/scores` breaks line-item URLs carrying a query string (P3).
- No tenant-scoped pack-overlay route now that /admin/packs is platform-only (product decision).
- LTI registration URLs (jwks/login/token) not safety-checked at save time (checked at use) (P3).
- integration-svc own error handler not reviewed for 5xx echo (P2 follow-up).

## From B03 (frontend/Devin impacts)
- learning-svc denials now 404 {"error":"not_found"}; mastery user-token reads 403; homework/problem-session nonexistent learner 403 Forbidden (was 404 learner_not_found).
- NEW HEADER x-support-reason required for district/sponsor/platform admin child-level access in learning-svc (audited). Web touchpoint broken: apps/web/src/lib/api/adaptive-learning.ts:386-397 district objective pin sends no reason -> 404. Devin: add a support-reason prompt field for admin child-data access; send header.
- learning-svc service callers not forced to send x-tenant-id (pre-existing; single shared token reaches any tenant) — candidate hardening with per-service identity (G-093 family).

## From B05
- WEB_APP_URL unset in helm values: production reminder/nudge links point at http://localhost:3000 (P1 ops config; add to B17/env matrix).
- apps/web accept-invite page ignores ?invite= (nudge recipients land on error) — Devin item.
- family-svc collaboration invite links still carry &email= (P2).
- Postmark/Mailgun/SES events don't feed email_suppressions (P2 follow-up).
- Postmark webhook needs a public BFF path like SendGrid's (B01 allowlist entry).
- /api/comms/push/send has no rate limit (P3).
- B01 allowlist entries needed: comms GET+POST /api/comms/public/unsubscribe, POST /api/comms/webhook/email-events.
