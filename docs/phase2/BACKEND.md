# AIVO Phase 2 — Backend (delivered)

The enterprise surfaces now run on a **real backend** inside this Next.js app, ported from the
legacy **AIVO‑LMS** monorepo per `GAP-MAP.md`. The frontend contract (`src/lib/contracts/types.ts`)
is unchanged; `src/lib/api/index.ts` was swapped from mock bodies to real `fetch` calls (signatures
identical), and Prompt‑0's promise — *"swap each body for a real fetch"* — is fulfilled for the five
enterprise surfaces. Phase‑1 parent/teacher/learner surfaces remain mock‑backed (out of scope).

## Architecture

```
src/server/
  db/            Drizzle schema (33 tables) · client (PGlite default / Postgres 16 via DATABASE_URL)
                 · journaled migrations · seed (demo tenant + roster the frontend navigates to)
  core/          rbac (roles/permissions/tenant) · audit (sha256 hash chain) · http (actor/Result/guard)
  events/        typed event contract + in-process pub/sub bus persisted to event_log (the spine)
  brain/         AGENTIC: Brain Clone state · planner · orchestrator · 14 tutors · pedagogy/IRT/CBM
                 · adaptation (evidence-weighted) · guardrails · unified decision trace · LLM gateway
  services/      iep · progress · integrations (oneroster/lti/egress) · trust · content
  bootstrap.ts   wires engines (IEP dynamic-update, analytics egress) into the event spine
src/app/api/**   20 Next route handlers exposing the services (cookie auth → RBAC → service → Result)
```

**Driver:** PGlite (in‑process Postgres) runs the backend with zero external infra (dev + tests);
setting `DATABASE_URL` switches to managed **Postgres 16** (postgres‑js) — the only change needed.

## Run

```bash
npm install
npm run dev            # PGlite auto-migrates + seeds on first request
npm test               # 37 vitest tests (offline, no API key)
npm run build          # next build (all 20 API routes register; PGlite externalized)
npm run db:generate    # regenerate Drizzle migrations after a schema change
```

Sign in via the existing mock session (cookie `aivo_session`); the backend resolves the actor's
role + tenant from it. The brain runs deterministically without `ANTHROPIC_API_KEY`.

## Status by prompt

| Prompt | Surface | Delivered | Notes |
|---|---|---|---|
| 0 | Discovery | ✅ | `GAP-MAP.md` + 6 legacy cluster studies (`legacy-study/`) |
| — | Agentic brain | ✅ | Brain Clone + teach gate · in‑session planner · 14 tutors · degradation ladder · evidence‑weighted adaptation · **unified decision trace** · guardrails gate every AI‑to‑child generation |
| 1 | Living IEP | ✅ | Dynamic‑update engine (probe→proposal, never auto‑applies) · **N‑of‑M agreement state machine** · PLAAFP‑with‑evidence · goal bank · accommodations vs mods · service minutes (Medicaid/CPT, planned‑vs‑delivered) · meetings + PWN · e‑sign · computed completeness |
| 2 | Progress / standards / trace | ✅ | **CBM** (least‑squares trend, aim‑line, 4‑point rule, projection) · standards graph + alignment · decision trace = real engine output |
| 3 | Interop / analytics | ✅ | OneRoster 1.2 normalization · LTI 1.3 AGS write‑back · SSO records · **Caliper 1.2 + xAPI egress** · sync health · exports |
| 4 | Trust / safety / a11y | ✅ | Guardrails (filter/groundedness/PII/tone) + **crisis→human handoff + guardian/counselor alert** · HITL review queue · model disclosure · tamper‑evident audit + export · 5‑level a11y engine + access methods · VPAT |
| 5 | Content Studio | ✅ | Versioned lesson model (draft→review→published) · standards/IEP tags · tutor/surface · QTI 3.0 items · L1–L5 targeting · review/publish gate |

## Cross‑cutting guarantees (asserted in every surface)

- **Tenant isolation** — `tenant_id` on every table; every query scoped to the actor's tenant (tested).
- **RBAC** — permission‑gated routes; parent/caregiver reads scoped to guarded learners (tested 403s).
- **Event‑driven** — IEP proposals, decision traces, and analytics egress flow through the event bus; engines subscribe, nothing polls.
- **Audit** — every sensitive child‑record read/write appends to the hash‑chained, PII‑redacted, tamper‑evident log (tamper + redaction tested).
- **DB changes** — Drizzle migrations in `src/server/db/migrations` generated from the schema source of truth.
- **Tests** — 37 vitest tests, all offline/deterministic; `next build` green.

## Honest scope notes

- **Spec certification:** OneRoster/LTI/QTI/Caliper logic is **spec‑shaped and unit‑tested**, not run through formal conformance suites — that's a certification task beyond this implementation.
- **SSO (SAML/OIDC/SCIM):** modeled as connection records + role mapping; the cryptographic handshake/token exchange is the deployment seam.
- **LLM:** brain enrichment is optional; the deterministic fallback is the default so everything runs and tests without a key. Production should set `ANTHROPIC_API_KEY` (model via `ANTHROPIC_MODEL`).
- **PWN / exports:** generate audited artifact URLs; binding to a document renderer/object store is a deployment seam.
