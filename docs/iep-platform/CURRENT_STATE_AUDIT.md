# Current-state audit — every IEP-shaped store, endpoint, worker, event, client

- Audited starting SHA: `8d468f61836ed76ebf967c225015595e24aca939` (origin/main)
- Method: parallel code audit of executable paths and tests. Nothing below is
  credited from an ADR, type, comment, or design file alone; each claim was
  verified in code. ADR claims that code does not implement are flagged.

## Headline finding

**Three parallel IEP-shaped systems exist, plus two mirrors — none is a
single canonical plane:**

1. **apps/web Living IEP** — the governed, real implementation (ADR 0010).
2. **assessment-svc + `@aivo/db` legacy `iep_*` family** — a second full
   authoring/evaluation stack that **no in-repo frontend consumes**
   (headless; `packages/api-client` client has zero importers).
3. **brain-svc `brain_states.iep_profile`** — a jsonb IEP-shaped mirror built
   from parent intake by the clone pipeline, never reconciled with either
   store, exposed by family-svc and therapist views.
4. **identity-svc `iep_records`** — district-console compliance mirror with
   its own write route (`POST /api/district/iep`) that bypasses every
   authoring lifecycle.
5. **family-svc composite reads** — derive goal "progress" on the fly from
   `brain_states.mastery_levels` by exact domain-string match with a `|| 0`
   fallback (mismatch renders 0%, violating "never substitute zero").

### Addendum — red-team 2026-09-03 (district → classroom journey)

The red-team audit (`AIVO_IEP_E2E_Red_Team_20260903.md`) verified fourteen
gaps on the journey itself, independent of the store split above. State
after this branch (per-gap detail in GAP_LEDGER §Red-team ledger):

- **Authority** — iep-svc mutation gates were relationship-only (`requireStaffOnLearner`);
  they now go through a versioned action policy. The BFF's permission
  fallback, the provider window and the campus scope are DB-backed.
- **Implementation loop** — responsibilities, acknowledgments, blockers and
  the classroom-teacher projection exist in iep-svc; activation blocks
  until every implementer is assigned.
- **Writers** — assessment-svc's IEP drafts/amendments writers and the web
  legacy create/import path answer 410 under `iep_canonical_cutover`; the
  full legacy-writer inventory is pinned and CI-gated.
- **Still open** — referral → eligibility orchestration (P1-10), the
  progress due-date engine (P1-13), placement/transition editors on the
  canonical authoring page (P0-07 remainder).

## Store-by-store matrix

### 1. apps/web Living IEP (authoritative today for authoring/compliance)

| Property | Finding |
| --- | --- |
| Owning service | apps/web Next.js BFF (in-process services, `src/server/services/iep/*`, ~25 modules) |
| Physical DB | The web app's OWN database: PGlite in dev/test (refused in prod), dedicated Postgres 16 via `DATABASE_URL` **explicitly required to be separate from packages/db** |
| Tables | ~33–34 (`iep.ts` + `iep_lifecycle.ts`): profiles, plaafp(+evidence), goals, accommodations, services(+delivery), meetings, signers, signatures, proposals(+votes, legacy frozen), revisions, goal_bank, ingestions(+items), goal_progress, lifecycle transitions, readiness policies, evidence requirements, evidence snapshots, generations, versions, recommendations(+decisions), apply sagas, tasks, notification outbox |
| Authoritative? | Yes (ADR 0007/0010) for authoring, versions, signatures, lifecycle |
| R/W | ~47 `/api/iep/*` route handlers; all writes through service layer |
| Scoping | `authorize(perm)` + `assertCanReadLearner`; tenant demo default (`tenant-demo`); therapist caseload via `iep_services.providerId` (ignores profile status — a stale service line grants indefinite read); some tenant-wide loads filtered in JS |
| Lifecycle vocabulary | The 15-state ADR 0010 machine, `LEGAL_TRANSITIONS` whitelist, append-only transitions — REAL and tested |
| Versioning | Immutable sha256 hash-addressed versions, v0 preserved, parent lineage |
| Signatures | Version-hash-bound, voided on content change (ADR 0010); UI identifies "own signature" by name string (defect); `requestSignature` is an admitted demo no-op (audits + events, no delivery flow) |
| Progress | **Defective by design**: `iep_goal_progress` 0–100 blend, exponential decay across manual/probe/AI sources; `findGoalForSubject` bidirectional substring matching; universal 50/80 bands (`statusFromPct`, duplicated `statusForPct`); MASTERY_UPDATED tutor mastery written directly as goal progress via a NON-durable in-process subscriber (events lost during downtime); drafter caps targets at `min(80, pct+20)` |
| Billing | `service.ts:70` hardcoded `$4.13/min` Medicaid figure — **fixed on this branch** (now billable minutes) |
| Consumers | Web UI (8-tab LivingIEP, wizard, ingestion, readiness, recommendations inbox, task center, parent review, caregiver panel, district lifecycle ops, school SPED workspace) — all real-data, honest states |
| Migration disposition | PRIMARY migration source → canonical `sped_*`; then read adapters; write routes 410 at cutover |
| Retirement plan | Service layer retired post-cutover; UI repointed to iep-svc APIs |

### 2. `@aivo/db` legacy `iep_*` + assessment-svc (headless parallel stack)

| Property | Finding |
| --- | --- |
| Owning service | assessment-svc (~45 working `/api/iep/*` endpoints: PDF/text intake with AV hardening, eligibility evaluations with qualified-team decision record, draft authoring, team collab with threaded comments, typed-name e-signatures, hashed-token parent share links, progress notes/quarterly reports/amendments, 90/60/30 reminders) |
| Physical DB | Platform Postgres (`@aivo/db`), tables `iep_profiles`, `iep_goals`, `iep_documents`, `iep_evaluations`, `iep_drafts`, `iep_amendments`, `iep_present_levels`, `iep_progress_notes`, `iep_progress_reports`, `iep_revisions`, `iep_services`, `iep_comments`, `iep_team_members`, `iep_parent_share_links`, `iep_review_reminders` |
| Tenant scoping | **Only `iep_evaluations` has `tenant_id`.** Core tables are learner-id-scoped only; family-svc reads them on the unscoped service connection; admin-svc's profiles rollup is forced cross-tenant |
| Authoritative? | Contradiction: ADR 0009/0010 designate its evaluation workflow as the IDEA team-decision boundary, but the stack is HEADLESS — no in-repo client calls it |
| Consumers | None in-repo (generated api-client unimported); family-svc reads some tables |
| Migration disposition | Evaluation workflow + decision records migrate as canonical evaluation references; authored content migrates as historical versions; tables read-only at cutover, retired after window |

### 3. brain-svc (mirror + global sync job)

| Property | Finding |
| --- | --- |
| `iep_progress_sync.py` | Standalone worker mapping latest mastery onto ALL tenants' active goals in one transaction (no tenant partitioning, no advisory lock, docstring claims a CronJob that doesn't exist — only compose one-shot + self-loop); writes `iep_goals.current_progress` with a 5-point delta gate; parent-visible notes silently never fire for family-svc-created goals (env author id + profile id both absent); exact lowercase domain match, silent skip on mismatch |
| `brain_states.iep_profile` | Independent jsonb IEP-shaped mirror from parent intake; never reconciled |
| Migration disposition | Sync job RETIRED (replaced by durable observation ingestion with explicit links); jsonb mirror becomes read-only intake evidence; brain-svc submits evidence/recommendations via iep-svc APIs only |

### 4. identity-svc / admin-svc / family-svc surfaces

| Surface | Finding | Disposition |
| --- | --- | --- |
| identity-svc `iep_records` + `POST /api/district/iep` | District-console mirror with overlapping fields (goals, accommodations, placement, reviewDate), a live write route bypassing the authoring lifecycle, and test-mode fixture seeds | Freeze writes; migrate distinct facts; retire |
| admin-svc `/iep/*` | Two read-only oversight endpoints (tenant-pinned evaluations; cross-tenant profiles rollup for PLATFORM_ADMIN — forced by missing tenant column) | Rebuilt on canonical read models |
| family-svc `/api/family/iep/*` | 20+ read endpoints deriving progress from mastery domain-matching (`masteryMap[domain] || 0` renders 0% on mismatch); one write (`contribute` → `iep_goals` row, audited); mastery-scale inconsistency (`extractBrainMastery` misses 0..1 normalization → some endpoints under-report to ~0–1%) | Reads repointed to canonical family projection; contribute becomes canonical parent-input API |
| packages/scoring `dape.ts` | Goal-text keyword regex (`'ball'`, `'stand'`, `'rock'`…) assigns DAPE tracks; unmatched motor goals default `locomotor` | Replace with explicit goal-skill links at migration |

### 5. AI plane (ai-svc, responsible-ai-svc)

| Property | Finding |
| --- | --- |
| ai-svc | FastAPI + LiteLLM, fallback chain, self-hosted-first routing with canary SLO halts, per-tenant budget ledger + 429s, routing receipts, 4-gate output filter, prompt registry. Living IEP drafter calls `POST /api/ai/iep/draft` (pydantic-validated, one repair retry) as tier 1 of a 3-tier cascade ending in a deterministic grounded builder |
| responsible-ai-svc | Regex policy evaluate route, NIST-AI-RMF-shaped model registry, stacked platform/district/tenant policies, kill-switch machinery |
| Gap | No agent surface: nothing session-scoped, tool-using, citation-validated, or audience-aware existed before this branch |

### 6. Events & interoperability plane

| Property | Finding |
| --- | --- |
| @aivo/events | ~150 dotted names, versioned envelope (v1), one JetStream subject rule, idempotency helper. Transport is split: web BFF in-process bus + durable consumers vs services' shared transactional outbox (`adaptive_event_outbox`, FOR UPDATE SKIP LOCKED, dead-letter, replay) |
| integration-svc | Working OneRoster CSV/REST, Clever, ClassLink, Google Classroom, Canvas, Schoology, PowerSchool connectors; checkpointed idempotent sync with mutation caps; BullMQ+Redis; LTI 1.3. **No Ed-Fi adapter, no IEP import/export** |
| Migration journal | `packages/db/drizzle/` + `meta/_journal.json` (through 0216) with down/ counterparts and a schema↔migration parity test. (`packages/db/migrations/` is a legacy parallel set ending 0055 — do not extend) |

### 7. Roles & authorization

| Property | Finding |
| --- | --- |
| Role vocabulary | `packages/security/src/roles.ts`: PARENT, LEARNER (no STUDENT), TEACHER, CAREGIVER, THERAPIST, PLATFORM_ADMIN, DISTRICT_ADMIN, SCHOOL_ADMIN, SPED_LEAD, sponsor + internal roles; permission registry incl. IepRead/IepWrite; learner-permission catalogue with sensitive category `iep_record` |
| Canonical resolver | `packages/db/src/learner-access.ts` (`resolveLearnerAccess`): relationship-derived, district/platform child-level reads require an audited `supportReason` — well designed but NOT uniformly adopted (family-svc had shadow resolvers per ADR 0007; identity-svc console bypasses) |
| JWT/tenancy | Tenant/school scope exclusively from verified JWT; PLATFORM_ADMIN refused on customer consoles except audited impersonation; ADR 0020 active-role hint hook |

## ADR claims verified vs. code

| Claim | Verdict |
| --- | --- |
| ADR 0010 lifecycle/readiness/snapshot/generation/saga/activation | REAL, tested (preserve — ported to iep-svc, not rebuilt) |
| ADR 0007 "one access resolver" | Partially real; adoption uneven |
| brain-svc sync "runs as CronJob" (docstring) | FALSE — no k8s manifest exists |
| identity-svc `iep_records` "no new writers" (ADR 0010) | FALSE — `POST /api/district/iep` writes it |
| assessment-svc evaluation workflow as the IDEA boundary | Code exists and works but is headless — no client reaches it |

## Audit coverage note

Eleven audit lanes ran; the mobile-surface and remaining-conventions lanes
were still completing when this document was first cut and their findings are
folded into `GAP_LEDGER.md` as they land. Every disposition above is
actionable regardless.
