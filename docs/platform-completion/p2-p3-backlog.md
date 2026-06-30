# P2 / P3 Backlog — Implementation-Ready Tickets

_Regenerated from the live release-gate output (`.sweep/findings-*.json`).
Machine-readable list: [`p2-p3-backlog.json`](./p2-p3-backlog.json)._

**Current totals: 149 P2 · 6 P3** (down from 292 P2 at sweep start). Regenerate
with `pnpm release:gate`.

| Theme (gate) | Count | Sev | Status |
|---|---|---|---|
| Mobile↔web read parity (`mobile:parity:strict`) | 132 | P2 | open — needs per-screen UX work |
| i18n long-tail (`i18n:audit`) | 11 | P2 | open — Crowdin MT pipeline |
| Built-but-unwired surfaces (`prod:gaps`) | 6 | P2 | open — product/IA decision |
| Reserved feature flags (`feature-flag:audit`) | 6 | P3 | open — planned features |

## Resolved this sweep (were open tickets)

- ✅ **B1 — forms swallowing errors** (`forms:audit` 3→0): `catch` + error state
  added to therapist-notes, DistrictSchoolAdmins, SchoolStaff.
- ✅ **B3 — audit-trail coverage** (`audit-trail:audit` 97→0): 60 real audit
  emits + 39 justified allowlist classifications across 18 surfaces.
- ✅ **B4 — feature-flag drift & dead deps** (`feature-flag:audit` 13→0): GA-flag
  manifest defaults reconciled; 10 dead deps removed.
- ✅ **Demo placeholders, persistence stubs, "coming soon", RoleSelect, inert
  mic** — all cleared (see `release-readiness-report.md`).
- 🟡 **B5 — i18n** (`i18n:audit` 26→11): backend server maps + help-center
  catalogs **done** for 8 locales; the apps/web long-tail remains (below).

---

## B2 — Web↔mobile read divergence (`mobile:parity:strict`, 132 P2) — OPEN

**Impact:** A mobile screen and its web counterpart fetch different data.
**Why not auto-fixed:** the gate flags any read-shaped `api.*` the mobile screen
doesn't call; making the screen call a read it doesn't *render* passes the gate
without delivering parity (gate-gaming). Real fixes are per-screen.
**Fix:** per persona (caregiver, teacher, therapist, parent), for each flagged
screen decide what it should display, then fetch + render + add loading/empty/
error states to match web. One PR per persona; done when that persona's count → 0.

## B5-residual — i18n apps/web long-tail (`i18n:audit`, 11 P2) — OPEN

**Impact:** ~3.8k untranslated strings/locale in apps/web fall back to English at
runtime; partial `es` help-center/server-map.
**Fix:** drive through the Crowdin MT pipeline (`crowdin.yml`,
`.github/workflows/i18n-mt.yml`); complete the `es` help-center catalog (currently
a partial stub vs en's 170 keys). The baseline ratchet guarantees monotonic
progress. Done when per-locale `missing` trends to 0 across certified journeys.

## B6 — Built-but-unwired surfaces (`prod:gaps`, 6 P2) — OPEN

Real, implemented backends/pages that nothing references:
- `/api/learn/slp/[learnerId]`, `/api/residency/evaluate`,
  `/api/transition/compliance`, `/api/trust/review/[id]/resolve` — compliance/
  special-needs endpoints with no app consumer.
- `/learner/special-needs`, `/learner/surfaces` — complete learner pages absent
  from any nav.

**Why not auto-fixed:** wiring requires product/IA decisions — *which* learners
should see "special needs" (gating, kid-appropriate labeling), where compliance
endpoints surface and to whom. A wrong guess is itself a defect.
**Fix:** owner decides IA + gating per item, then wire nav/consumer + RBAC + i18n,
or remove if deprecated.

## P3 — Reserved feature flags (`feature-flag:audit`, 6 P3) — OPEN

`districtEnterpriseMode`, `delegatedAdminRbacV2`, `sisSync`, `lti13`,
`tutorAgenticMode`, `adaptiveBaselineV2` — env-var flags defined ahead of their
consumers. Building each feature is out of scope; remove the entry or wire the
consumer as each ships.

---

### Working the backlog

1. Pick a ticket; run its gate (`pnpm mobile:parity:strict`, `pnpm i18n:audit`,
   `pnpm prod:gaps`) for the exact file/line list.
2. Fix, add the layer-appropriate test, re-run the gate to 0 for that theme.
3. `pnpm release:gate` stays green (it blocks CI).
