# Enterprise Surfaces — Implementation Status & Traceability Map

This maps every prompt in this handoff to the code that implements it and the verification that
proves it. It is the surface → implementation → verification record the prompts ask for
(INTEGRATION-PROMPT "Definition of done", REPO-MIGRATION PROMPT 4 "WIRING-REPORT", Phase-3 "every
doc is evidence-backed").

**Repository:** `AIVO-LEARNING-ENTERPRISE-READY` (the new repo with the rebuilt frontend).
**Status as verified:** `tsc --noEmit` clean · **97/97 vitest tests pass** · `next build` succeeds ·
all five surfaces render HTTP 200 with real, server-computed data · role-gating enforced
(401 unauth → 403 wrong-role → 200 authorized) on the HTTP boundary.

> Data model used by these surfaces: Drizzle ORM over PGlite (`src/server/db`), an in-process event
> bus (`src/server/events`), a hash-chained tamper-evident audit log (`src/server/core/audit.ts`),
> and RBAC + tenant scoping (`src/server/core/rbac.ts`, `scope.ts`). The frontend talks to the
> surfaces through Next route handlers under `src/app/api/**`, which return the same
> `{ status, data } | { status, error }` envelope the Phase-1 mock layer already exposed
> (`src/lib/api/index.ts`). Pre-existing Phase-1 surfaces (parent/teacher/therapist/admin consoles)
> remain mock-backed by design — only the five enterprise surfaces below are wired to real services.

---

## Surface 1 — Living IEP · `IEPLifecycle.dc.html` (Backend Phase A)

| Layer | Files |
|---|---|
| Route | `src/app/(staff)/learners/[learnerId]/iep/page.tsx` (+ parent read-scoped at `src/app/parent/learners/[learnerId]/iep`) |
| UI | `src/components/iep/LivingIEP.tsx` — 6 tabs (Present Levels · Goals · Accommodations · Services · Meetings & PWN · Signatures) + the living-IEP agreement banner |
| API | `src/app/api/iep/[learnerId]/route.ts`, `.../proposal/[proposalId]/agree`, `.../signature`, `.../pwn`, `.../export`, `src/app/api/goal-bank/route.ts`, `src/app/api/audit/route.ts` |
| Service | `src/server/services/iep/service.ts` (assembles contract, computes completeness / delivered % / Medicaid $), `src/server/services/iep/engine.ts` (dynamic-update engine → proposals) |
| Schema | `src/server/db/schema/iep.ts` (profiles, plaafp(+evidence), goals, accommodations, services(+delivery), meetings, signers, **proposals + proposal_votes + revisions**) |
| Tests | `src/server/__tests__/iep.test.ts` |

**Living-IEP loop (the headline):** the engine subscribes to engagement/mastery/probe events and emits
a *proposal* — never auto-applied. The agreement state machine is `open → (N-of-M signers agree) →
applied`, votes are idempotent per actor, and the applied diff + every vote is written to the
append-only audit log. Verified: voting twice as the same actor holds at `agreed: 2 / needed: 3`
(no double-count); reaching N flips `applied: true`. PLAAFP claims link to source event/probe IDs;
goal bank is queryable; accommodations-vs-modifications, planned-vs-delivered service minutes
(Medicaid flag + CPT), meetings + PWN generator, and timestamped e-signatures are all present.
RBAC: staff write, parent read-only (`readOnly` prop drives the UI).

## Surface 2 — Progress monitoring, standards & decision trace · `StandardsProgress.dc.html` (Phase A + C)

| Layer | Files |
|---|---|
| Route | `src/app/(staff)/learners/[learnerId]/progress/page.tsx` |
| UI | `src/components/progress/StandardsProgress.tsx` (progress · standards-alignment · AI decision-trace tabs) |
| API | `src/app/api/progress/[learnerId]/route.ts`, `.../probe`, `.../trace/[traceId]/flag`, `.../trace/[traceId]/override`, `.../trace/export` |
| Service | `src/server/services/progress/service.ts` (CBM probe store, baseline + aim-line, least-squares trend, 4-point decision rule, goal projection) |
| Schema | `src/server/db/schema/progress.ts` |
| Engine | decision trace persists the **real** adaptation engine's `{signal, profile, rule(+confidence), action, outcome}` with source event IDs — `src/server/brain/{orchestrator,adaptation,pedagogy}.ts` |
| Tests | `src/server/__tests__/progress.test.ts`, `brain.test.ts`, `brain-agentic.test.ts` |

The decision trace reflects the actual brain/adaptation engine, not a fabricated log. Recording a CBM
probe drives the 4-point rule and feeds the Living-IEP dynamic-update engine.

## Surface 3 — Interoperability & analytics egress · `Integrations.dc.html` (Phase B + D)

| Layer | Files |
|---|---|
| Route | `src/app/admin/integrations/page.tsx` |
| UI | `src/components/admin/IntegrationsView.tsx` (rostering/SSO · SIS/LMS write-back · analytics & exports) |
| API | `src/app/api/integrations/route.ts`, `.../[id]/connect`, `.../[id]/sync`, `.../export`, `.../lti/[lineItemId]/score` |
| Service | `src/server/services/integrations/service.ts`, `egress.ts`; connectors `connectors/oneroster.ts` (OneRoster 1.2 REST+CSV), `clever.ts`, `sso.ts` (SAML/OIDC), `lti.ts` (LTI 1.3 + AGS grade passback) |
| Schema | `src/server/db/schema/integrations.ts` |
| Tests | `src/server/__tests__/integrations.test.ts` |

KPIs are computed from synced roster + IEP service-compliance + decision-trace growth (not hardcoded).
A roster sync maps a OneRoster CSV / Clever / OneRoster payload through the connectors and returns
`{ added, updated, errors }`. Caliper/xAPI egress + scoped exports are wired in `egress.ts`.

## Surface 4 — Trust, safety, audit & accessibility · `TrustSafety.dc.html` (Phase E + F)

| Layer | Files |
|---|---|
| Route | `src/app/admin/trust/page.tsx` |
| UI | `src/components/admin/TrustSafety.tsx` (AI guardrails + human-in-loop · accessibility engine · audit log · compliance) |
| API | `src/app/api/trust/route.ts`, `.../guardrail/[key]`, `.../audit/export`, `.../vpat` |
| Service | `src/server/services/trust/service.ts`, `accessibility.ts` (5 functioning-level contracts, AT matrix), `vpat.ts` (WCAG 2.2 AA VPAT generator) |
| Guardrails | `src/server/brain/guardrails.ts` (pre-generation filter, groundedness, PII redaction, tone, crisis-language → human handoff) |
| Schema | `src/server/db/schema/trust.ts` |
| Tests | `src/server/__tests__/trust.test.ts`, `a11y.test.ts` |

Audit log is immutable + hash-chained (`src/server/core/audit.ts`) — every child-record read/write
appends an entry; tamper is detectable. VPAT is generated from genuine WCAG 2.2 criteria.

## Surface 5 — Content Studio (curriculum CMS) · `ContentStudio.dc.html` (Phase C)

| Layer | Files |
|---|---|
| Route | `src/app/admin/content/page.tsx` |
| UI | `src/components/admin/ContentStudio.tsx` (library · editor · review queue) |
| API | `src/app/api/content/route.ts`, `.../lesson/[id]/review`, `.../lesson/[id]/publish` |
| Service | `src/server/services/content/service.ts` (lesson model, standards + IEP-domain tagging, tutor/surface assignment, L1–L5 targeting, draft → review → published workflow) |
| Schema | `src/server/db/schema/content.ts` |
| Tests | `src/server/__tests__/content.test.ts` |

Publish is gated on both a curriculum and an accessibility reviewer check; functioning-level targeting
honors the accessibility contract.

---

## Cross-cutting & later phases

- **Compliance (COPPA/FERPA/SOC 2)** — `src/server/services/compliance/{consent,dataRights,retention}.ts`,
  `src/app/api/compliance/consent`, `src/app/api/learners/[learnerId]/data-rights`; verifiable consent,
  FERPA export/correct/erase, retention jobs. Docs: `docs/phase3/COMPLIANCE.md`, `DPA-TEMPLATE.md`.
  Tests: `compliance.test.ts`.
- **Phase-2 gap map** — `docs/phase2/GAP-MAP.md`. **Phase-3 hardening** — `docs/phase3/`
  (READINESS-MAP, SECURITY, A11Y, PERF, OBSERVABILITY, RELEASE) with matching tests
  (`security.test.ts`, `perf.test.ts`, `observability.test.ts`, `release.test.ts`,
  `e2e.test.ts`, `contract.test.ts`, `route.test.ts`).
- **Multi-tenant isolation, RBAC, audit, event-driven** — asserted in `security.test.ts` and
  enforced in `src/server/core/{rbac,scope,audit}.ts` and the event bus `src/server/events/`.
- **i18n** — `next-intl` namespaces `iep.* progress.* integrations.* trust.* content.*` in
  `messages/en.json` (single-locale Phase 1; structure ready for more — `src/i18n/request.ts`).

## How to re-verify locally

```bash
npm ci
npm run typecheck && npm run test && npm run build
# then, against `npm start` (PORT=3100), with a base64 {userId,role} session cookie:
#   /api/iep/liam (teacher) → populated; /api/iep/<noLearner> → data:null → empty state
#   /api/integrations (teacher) → 403; (admin) → 200
```

> Note on the design references in this folder: `support.js` is intentionally **not** included, per
> INTEGRATION-PROMPT ("Do NOT ship support.js or copy HTML"). The `.dc.html` files are kept as the
> visual source-of-truth spec only; they are not imported into the Next build graph.
