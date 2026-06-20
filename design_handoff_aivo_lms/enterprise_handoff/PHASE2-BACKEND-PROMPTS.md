# AIVO Phase 2 — Backend Implementation Prompts

**Critical context:** the AIVO backend is **NOT greenfield.** It is a mature pnpm/turbo monorepo —
~32 microservices under `services/` and ~40 shared packages under `packages/`. Phase 2 is
**extend-and-complete**, not build-from-scratch. Wiring Phase-1 frontend surfaces revealed which
capabilities already exist, which are partial, and which are genuinely missing. These prompts make
that explicit so Claude Code never re-implements what's there and never ships a stub.

> **Golden rule for every prompt below:** *Discover before you build.* Grep the service/package,
> read the real Drizzle schema in `packages/db`, the events in `packages/events`, and existing routes.
> Extend the existing module. No mock data, no `TODO`, no placeholder handler reaches a PR.

---

## PROMPT 0 — Discovery & gap map (run first, no code)
```
You are extending the AIVO backend (pnpm/turbo monorepo: services/*, packages/*). Before any
implementation, produce a capability gap map. For each Phase-2 surface
(IEPLifecycle, StandardsProgress, Integrations, TrustSafety, ContentStudio), do the following and
write findings to docs/phase2/GAP-MAP.md:

1. Identify the owning service(s) and package(s). Known anchors:
   - IEP: services/admin-svc/src/routes/iep.ts (read-only oversight), services/ai-svc IEP drafter
     (parse-iep, iep/draft, draft-goal), packages/db tables iep_evaluations / iep_profiles / iep_goals.
   - Curriculum/content: services/curriculum-svc, packages/curriculum-authoring, item-bank,
     content-pack, skill-graphs, scoring, pedagogy.
   - Integrations: services/integration-svc (connectors/, lti/, pipeline/), packages/sso.
   - Responsible AI / safety: services/responsible-ai-svc, services/audit-svc, packages/audit-client,
     packages/accessibility-contract, aac-bridge, level-transforms, learner-surfaces.
   - Engagement spine: services/engagement-svc, packages/events.
2. For each surface, classify every capability as EXISTS / PARTIAL / MISSING with file evidence.
3. List the database tables that exist vs. need adding (read packages/db schema — do not guess).
4. List the domain events that exist in packages/events vs. need adding.
Output the GAP-MAP.md table. Do not write feature code in this step.
```

---

## PROMPT 1 — Living IEP (dynamic + team agreement)  · extends admin-svc, ai-svc, db, events
```
The IEP backend already has: iep_evaluations/iep_profiles/iep_goals tables (packages/db), an AI
drafter (services/ai-svc: parse-iep, iep/draft, draft-goal producing status=ai_draft), and read-only
oversight (services/admin-svc/routes/iep.ts). What's MISSING is the *living* loop. Build it without
re-implementing the above:

1. **Dynamic update engine** (new module in services/ — name it iep-svc if no IEP-owning write
   service exists; otherwise extend the one that owns iep_* writes). Subscribe to engagement +
   mastery + probe events (packages/events). On qualifying signal, generate a *proposal* (reuse
   ai-svc drafter for text) — never auto-apply.
2. **Team-agreement state machine**: proposal → pending → (N-of-M required signers agree) → applied
   | (disagree/discuss) → revised. Persist proposals, votes, and the applied diff. Add tables via a
   packages/db migration (proposals, proposal_votes, iep_revisions) — append-only revision history.
3. **PLAAFP with evidence**: present-levels records that link each claim to source event/probe IDs.
4. **Goal bank**: a queryable bank of standards-aligned goal templates (seed from a real source;
   expose search by domain/standard). 5. **Accommodations vs modifications**, **service minutes**
   (planned vs delivered, Medicaid-billable flag + CPT), **meetings + Prior Written Notice**
   generator, **e-signatures** (timestamped, tamper-evident → audit-svc).
Every state change emits an event and writes to the audit log. Powers designs/IEPLifecycle.dc.html
(6 tabs + the living-IEP agreement banner). Full RBAC: staff write, parent read-scoped. No mock data.
```

---

## PROMPT 2 — Progress monitoring, standards graph & decision trace · extends curriculum-svc, learning-svc
```
Grep confirmed NO cbm/probe/standards-alignment/caliper code exists yet. Build, grounded in the
existing curriculum-svc + packages (skill-graphs, scoring, pedagogy, item-bank):
1. **CBM probe store + analytics**: probe results table, weekly-cadence model, baseline + aim-line,
   least-squares trend, decision rules (e.g. 4-point), goal projection. Expose per-goal series.
2. **Standards graph**: model CCSS / TEKS / state SPED / WIDA; tag every lesson + item to standard(s)
   and IEP goal domain(s) (extend packages/skill-graphs / item-bank). Coverage / mastery / gap queries.
3. **Alignment reporting**: exportable coverage report per district scope & sequence.
4. **Decision trace**: persist the adaptation engine's decisions as {signal, profile, rule(+confidence),
   action, outcome} with the source event IDs, queryable + exportable for audit. This is the data
   behind designs/StandardsProgress.dc.html (decision-trace tab) — it must reflect the REAL engine
   (learning-svc / brain-svc), not a fabricated log. Powers designs/StandardsProgress.dc.html.
```

---

## PROMPT 3 — Interoperability & analytics egress · extends integration-svc, packages/sso
```
services/integration-svc already has connectors/, lti/, pipeline/, queue/. Extend it; do not fork.
1. **Rostering**: implement/complete OneRoster 1.2 (REST + CSV), Clever Secure Sync, ClassLink,
   Google Classroom roster import. Sync health, record counts, last-sync, error queue surfaced.
2. **SSO**: complete SAML 2.0 + OIDC + SCIM via packages/sso (Azure AD, Google, Clever/ClassLink).
3. **LTI 1.3**: confirm launch + Assignment & Grade Services (grade passback) in src/lti; finish
   PowerSchool / Infinite Campus / Canvas / Schoology write-back connectors.
4. **Analytics egress**: Caliper 1.2 + xAPI event emitters off packages/events; scoped REST + GraphQL
   read APIs; CSV/XLSX/PDF + FERPA-scoped full export. Cohort/subgroup (IEP/EL/FRL/504) outcomes +
   IDEA Part B / Title I reports (extend services/reports-svc). Powers designs/Integrations.dc.html.
```

---

## PROMPT 4 — Trust, safety, audit & accessibility engine · extends responsible-ai-svc, audit-svc, packages
```
1. **Child-facing AI guardrails** (services/responsible-ai-svc): pre-generation content filter,
   groundedness/citation check, PII redaction, tone policy, human-in-the-loop review queue, and a
   crisis-language → human-handoff + guardian/counselor alert path. Wire into the tutor generation
   path (ai-svc / tutor-svc) so nothing reaches a learner unscreened.
2. **AI transparency**: model-disclosure records + attestations surfaced to learner/parent
   (FTC + state AI-in-education alignment).
3. **Audit log** (services/audit-svc + packages/audit-client): immutable, tamper-evident, 7-yr
   retention; assert EVERY child-record read/write across services writes an audit entry. Add a
   searchable/exportable query API.
4. **Accessibility engine**: complete packages/accessibility-contract + aac-bridge + level-transforms
   + learner-surfaces so the 5 functioning levels truly morph the learner UI; AAC/switch/eye-gaze/
   partner-assisted/screen-reader inputs; PCS/SymbolStix/ARASAAC symbol libs (license-gated);
   dwell/scan tuning. Emit a VPAT artifact per release. Powers designs/TrustSafety.dc.html.
```

---

## PROMPT 5 — Content Studio (curriculum CMS) · extends curriculum-svc, curriculum-authoring, item-bank
```
packages/curriculum-authoring, content-pack, and item-bank already exist. Build the authoring CMS on
top of them — do not create a parallel content model:
1. Lesson authoring model (title, objective, ordered activity steps with step types), versioned with
   draft → review → published states.
2. Standards + IEP-domain tagging on lessons and items (shared with PROMPT 2's standards graph).
3. Tutor + surface assignment per lesson; QTI 3.0 assessment items in item-bank.
4. Functioning-level targeting (which of L1–L5 a lesson renders for) honoring packages/level-transforms.
5. Review/publish workflow with curriculum + accessibility reviewer checks. Powers
   designs/ContentStudio.dc.html (library / editor / review queue).
```

---

## Cross-cutting (assert in every PR, no exceptions)
- **Multi-tenant isolation** on every query (tenantId scoping — follow the existing pattern in admin-svc).
- **RBAC** via packages/admin-auth + role guards; **impersonation** is itself audited.
- **Event-driven**: the engagement/learning event stream (packages/events) is the spine of IEP,
  progress, decision-trace, and analytics — publish + subscribe, don't poll.
- **DB changes** are Drizzle migrations in packages/db, reviewed against the real schema. Never invent
  a column name — read first.
- **i18n**: server messages via the existing i18n-svc; namespaces align with the frontend keys.
- **Tests**: each service uses vitest/its existing harness — ship tests, not stubs. CI must be green.
- **Definition of done per track**: real data end-to-end, all states, audited, role-gated, tested,
  spec-certified where claimed (OneRoster, LTI, QTI, Caliper, VPAT), zero TODO/placeholder.

## Suggested order
PROMPT 0 (gap map) → 1 (living IEP, the moat) → 2 (progress/standards/trace) → 4 (trust/safety/audit,
gating for any AI-to-child path) → 3 (interop/analytics, clears procurement) → 5 (content CMS).
Run 0 first and let its GAP-MAP.md correct any assumption above before writing code.
```
