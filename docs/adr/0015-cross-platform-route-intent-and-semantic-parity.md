# ADR 0015 — Cross-Platform Route Intent & Semantic Parity

**Status:** Accepted · 2026-07-30
**Relates to:** design handoff `design_handoff_mobile_parity/` (PRODUCT-SPEC
invariants 1–10, boards 1a–1l), ADR 0020 §24 (super-app deep linking),
`apps/mobile/src/routeParity.ts`, `apps/mobile/src/navigation/*`,
`scripts/check-mobile-parity-strict.mjs`, `docs/product/admin-platform-scope.json`.

## Context

The mobile app declared route parity as a table of `web route → screen` pairs,
and the deep-link resolver reduced every match to three fields
(`screen`, `learnerId`, `stageTutor`). Everything else a URL carries was
destroyed in flight:

- `/learner/homework/<assignmentId>` lost the assignmentId and landed on
  generic intake; `/quiz/<id>` didn't resolve at all; `/teacher/quizzes/<id>`
  lost the quizId; `resources/<slug>` lost the slug.
- Query strings survived parsing but never reached a screen
  (`?mode=homework`, `?learnerId=…&plan=…`, `?tab=billing`, `?change=…`).
- Fragments were discarded at the parser (`url.split("#")[0]`).
- Subview routes (`…/curriculum`, `…/brain-profile`, `…/gradebook`,
  `…/homework`, `…/edit`) all opened the profile's default tab.
- A pre-auth link was held as bare segments, so context died at the
  sign-in boundary; a wrong-role link was silently dropped (`null`).
- Route equality ignored context, so quiz A and quiz B collapsed into one
  history entry, and Back could restore the wrong record.

A route is a **destination plus an intent**. Mapping a URL to a component that
ignores the URL's parameters is a dead link wearing a parity badge.

## Decision

### 1. Canonical route-intent contract

Every resolved link produces a `RouteIntent` (`apps/mobile/src/routeParity.ts`):

```ts
interface RouteIntent {
  v: 1;
  canonicalPath: string;              // web-shaped path, always kept
  role: AppRole | null;               // addressed role (null = global route)
  screen: string;                     // parity-table mobileScreen
  params: Record<string, string>;     // EVERY [param] capture, by name
  query: Record<string, string>;      // preserved verbatim (decoded)
  fragment: string | null;            // without "#"
  subview: string | null;             // deterministic tab/pane entry
  mode: string | null;                // requested interaction mode
  learnerContext: string | null;      // context-safety anchor
  parentDestination: string;          // Back target on a cold stack
  source: "nav" | "internal_link" | "email" | "push" | "universal_link" | "custom_scheme";
  receivedAt: string;                 // ISO-8601 receipt time
}
```

Definitions used throughout this ADR:

- **Canonical web route** — the Next.js route pattern (role-prefixed or
  global) that names the record and subview, e.g.
  `/parent/learners/[learnerId]/gradebook`.
- **Mobile screen** — the shell screen id (`routeParity.mobileScreen`) that
  hosts the destination natively.
- **Dynamic parameters** — every `[param]` capture, preserved **generically**
  in `params` (never as one-off fields like `assignmentId` on the resolution
  type — that was the P-01 failure mode).
- **Query parameters / fragment** — preserved verbatim; a row *declares* the
  keys its destination consumes (`queryKeys`, `fragments`) so the audit can
  compare declaration against consumption.
- **Requested subview / mode** — deterministic entry into a tab/pane
  (`subview`) or interaction mode (`mode`, e.g. `edit`, `homework`), derived
  from the row (`…/curriculum → subview:"curriculum"`), a declared fragment
  alias (`#recommendations → brain`), or `?mode=`.
- **Record identity** — `routeIntentKey(intent)`: canonicalPath + params +
  query + fragment + subview + mode. Two intents with different keys are
  different history entries (quiz A ≠ quiz B); source and receivedAt are
  delivery metadata, not identity.
- **Source** — how the link entered the app; carried for analytics and
  staleness policy, never for authorization.
- **Parent destination** — the nearest declared prefix route's screen
  (`…/learners/[id]/edit → learners`), used to seed the stack when a deep
  link lands on a cold start so hardware Back goes somewhere honest.
- **Platform availability** — a capability exists natively, or the
  nav-registry row carries `platform` + `exception` (PE-01…06), or the
  admin scope matrix (`docs/product/admin-platform-scope.json`) documents the
  web handoff. "All parity" is never claimed over an undocumented gap.
- **Authorization behavior** — resolution is fail-closed: a link addressed to
  a different role, or a global route the signed-in role has no mapping for,
  resolves to `{status:"wrong_role"}` and renders the recovery surface —
  never another role's screen, never a silent drop. The server re-checks
  authorization on every read/write regardless of what the intent claims.
- **Fallback behavior** — unknown first-party paths resolve to
  `{status:"unsupported"}` → recovery card with a secure "open on web"
  handoff on the same canonical path. Foreign hosts never enter the router
  (`parseDeepLink` returns `kind:"foreign"` → OS browser). Missing-parameter
  arrivals render each destination's safe recovery state — never the first
  record substituted.
- **History/back behavior** — `NavEntry` carries the full intent
  (persistence v2). Back restores the prior entry's complete intent; v1
  persisted state migrates with `intent:null`; a tampered v2 intent collapses
  the whole restore to the signed-in role's home (`isValidRouteIntent`).

### 2. Declarations, not conventions

- Role tables (`WEB_TO_MOBILE_ROUTE_PARITY`) gained optional `subview`,
  `mode`, `queryKeys`, `fragments` per row.
- Global routes live in ONE table (`GLOBAL_ROUTE_PARITY`) with per-role
  destinations (`/quiz/[id]` → learner take surface, teacher workspace;
  `accept-invite`, `welcome/[token]`, `reset-password`,
  `assessment/[learnerId]`, `profile-review/[learnerId]`) — not duplicated
  into role maps.
- Destination consumption contracts
  (`apps/mobile/src/navigation/destinationContracts.ts`) state per component
  which params/query/fragments/subviews it consumes, with literal source
  `evidence` strings. The runtime parity test fails when a route declares a
  parameter its destination does not consume, and when the evidence is
  missing from the component source.

### 3. One pipeline for every link source

Cold-start URL, foregrounded URL events, push-notification taps, in-app CTAs
(`navIntent`), and post-auth/role-switch replays all flow through
`parseDeepLink → resolveDeepRoute → navigate(screen, { intent })`. Pre-auth
links hold the **entire** pending link (segments + query + fragment + source +
receivedAt) in `PendingDeepLink`; the same mechanism replays a wrong-role link
after the user switches into the addressed role.

## Consequences

- Screens read their command via `useRouteIntent(screenId)`; nothing re-parses
  URLs, and in-app CTAs are indistinguishable from deep links.
- The strict parity auditor understands the widened row shape and verifies
  param→consumption; the runtime test asserts every named parameter, query
  key, fragment, subview, mode, source, and structural validity per row.
- The domain has no excused/late flags on grade scores and no teacher
  instructions/attachments/due dates on OCR homework assignments; those
  statuses are therefore never claimed on either platform (truth-condition
  rule, design doc 08).
- Admin roles (district/school/SPED/platform) ship as a documented web
  handoff (PE-01) via `docs/product/admin-platform-scope.json`, each row
  carrying rationale, owners, review date, deep-link and handoff behavior.
