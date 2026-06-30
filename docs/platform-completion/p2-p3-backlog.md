# P2 / P3 Backlog — Implementation-Ready Tickets

_Generated from the live release-gate output (`.sweep/findings-*.json`) on
2026-06-30. The full, machine-readable list of all 298 items is in
[`p2-p3-backlog.json`](./p2-p3-backlog.json). None of these block ship under the
P0/P1 bar; they are the prioritized next wave._

**Totals: 292 P2 · 6 P3.** Regenerate any time with `pnpm release:gate`.

| Theme (gate) | Count | Sev |
|---|---|---|
| Mobile↔web read parity (`mobile:parity:strict`) | 132 | P2 |
| Audit-trail coverage (`audit-trail:audit`) | 97 | P2 |
| i18n long-tail backlog (`i18n:audit`) | 26 | P2 |
| Feature-flag manifest/configmap drift (`feature-flag:audit`) | 13 + 6 | P2/P3 |
| Prod gaps (`prod:gaps`) | 8 | P2 |
| Demo/example placeholders (`prod:no-demo`) | 7 | P2 |
| Form error-state handling (`forms:audit`) | 3 | P2 |
| Persistence stubs (`persistence:stubs`) | 3 | P2 |
| Misc (`no-coming-soon`, `mobile:audit`, `onboarding:audit`) | 3 | P2 |

---

## Ticket B1 — Form submit handlers swallow errors silently (forms:audit, 3× P2)

**Impact:** A failed mutation shows no error to the user; the form looks like it
succeeded or hangs. Borderline P1 (broken error state) — recommend doing first.

- `apps/web/src/app/therapist/notes/page.tsx` — therapy-note `onSubmit` calls
  `api.*`/`fetch` with no `try/catch` and no error-state update.
- `apps/web/src/components/admin/DistrictSchoolAdmins.tsx` — same pattern.
- (3rd in `p2-p3-backlog.json`.)

**Fix:** wrap each submit in `try/catch`, set a translated error state, keep the
button enabled for retry, and add a component test for the failure path.
**Done when:** a forced 500 renders a visible, translated error and no fake success.

---

## Ticket B2 — Web↔mobile read divergence (mobile:parity:strict, 132× P2)

**Impact:** A mobile screen and its web counterpart fetch different data, so they
can disagree. Example: `web /caregiver/assignments` reads
`api.getMasteryMap(...)` + `api.listSessions(...)`, but mobile
`CaregiverAssignments` never calls them.

**Fix:** for each pair, align the mobile screen's reads to the web surface's
shared `api.*` calls (the parity auditor lists the exact missing call per
screen). Group by persona (caregiver, teacher, therapist, parent) and land one
PR per persona. **Done when:** `mobile:parity:strict` count for that persona → 0.

---

## Ticket B3 — Audit-trail coverage gaps (audit-trail:audit, 97× P2)

**Impact:** Sensitive reads/writes that are not yet emitting an audit event.
Compliance-relevant for IEP/therapy/assessment data.

**Fix:** for each flagged handler, emit the canonical audit event (actor, tenant,
subject scope, action) through the existing audit client/outbox. Prioritize
IEP/therapy/assessment/billing handlers first. **Done when:** the handler appears
in the audit-trail allowlist with a test asserting the event row is written.

---

## Ticket B4 — Feature-flag manifest vs production configmap drift (feature-flag:audit, 13× P2 + 6× P3)

**Impact:** `packages/feature-flags/src/enterprise-flags.ts` declares
`defaultValue: false` for flags that the production k8s configmap turns on (e.g.
`dataGovernanceCenter`, `responsibleAiGuardrails`). The manifest no longer
reflects reality, so local/preview environments diverge from prod.

**Fix:** reconcile each flag's manifest default with the intended production
state (or document the override explicitly). **Done when:** `feature-flag:audit`
P2/P3 → 0.

---

## Ticket B5 — i18n long-tail backlog (i18n:audit, 26× P2)

**Impact:** ~3,874 strings/locale remain untranslated (English fallback at
runtime) plus 8 English-seeded server maps (email/SMS/push/reports not localized)
and missing help-center catalogs for 8 locales. This is the accepted, ratcheted
backlog — it can only shrink (now CI-enforced).

**Fix:** drive through the Crowdin pipeline (`crowdin.yml`, `i18n-mt.yml`) per
locale; un-seed the `services/i18n-svc/src/translations/<loc>.ts` server maps;
add the 8 missing `apps/help-center/messages/<loc>.json` catalogs. Re-baseline
after each legitimate reduction. **Done when:** per-locale `missing` trends to 0
across certified journeys.

---

## Ticket B6 — Remaining prod-gap & placeholder cleanups (prod:gaps 8, prod:no-demo 7, persistence:stubs 3 — all P2)

- `prod:no-demo`: replace `@example.com` placeholder hints in
  `apps/mobile/src/screens/AuthScreens.tsx` and similar with neutral copy.
- `no-coming-soon`: `admin.school.pages.spedRoadmapTitle` still carries
  "coming soon" vaporware copy — either ship the SPED roadmap surface or remove
  the label.
- `onboarding:audit`: extract a shared `RoleSelect` component instead of the
  ad-hoc per-page role-claim inline flow.
- `persistence:stubs` (3): confirm each flagged store is dev-only/test-only or
  back it with a durable store.

**Fix:** mechanical; one cleanup PR per gate. **Done when:** each gate's P2 → 0.

---

### Working the backlog

1. Pick a ticket; run its gate directly (e.g. `pnpm forms:audit`) to get the
   exact file/line list.
2. Fix, add the layer-appropriate test, re-run the gate to 0 for that theme.
3. `pnpm release:gate` stays green (it already blocks CI).
