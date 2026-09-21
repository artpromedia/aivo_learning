# D03 — Sensitive user journeys: explicit identity + recovery states

> **Implementation status (2026-09-21):** shipped on `claude/tender-newton-6mf5c3` — §1 messaging `30abd95c` + comms reason codes and participants `6d3c498a`; §2 IEP exact-change consent `9dc12937` + the guardian-readable bound change on the consent wire `a94bdda7`; §3 safety-case operations `3c001691` + the review-carrying crisis event, review-scoped intents and the recipient notice page `65d8e170`. Every rendered state names the wire field it derives from; states with no backing read are documented as not rendered (no delivered/read receipt on messages; "apply failed" has no readable source; the prototype's per-recipient identity rail is not shown). Still open: a thread member with no relationship row is not refused by comms-svc; cross-tenant members are carried without a name; the api-client OpenAPI dumps for iep-svc/family-svc are stale (no CI gate references them).

Audit: 2026-09-21 (tied to C02, C06, C07). Three targeted journey repairs on the
current design system — not a platform reskin. Each is the UI contract over a
backend fix that already landed this session (see the 2026-09-21 remediation
ledger); this spec makes the client states explicit so a polished success
screen can never mask a pending/failed/denied operation.

## 1. Multi-child messaging (ties to C02 / A03-A04)

Backend shipped: comms-svc thread creation now establishes care-team authority
(`lib/recipients.ts`) and the send path validates `forLearnerId`; the parent
inbox resets its selection + composer on child switch (`MessagesView`).

UI contract:
- **Show the child + recipients next to the composer** — the active learner and
  the thread's participants are always visible while typing.
- **Truthful inbox scope**: filter threads by the selected learner (comms-svc
  `GET /api/comms/threads?learnerId=` supports this); on a household inbox,
  label every thread's child explicitly and remove any misleading
  selected-child subtitle.
- **Per-thread draft ownership**: drafts keyed by learner+thread; preserved on
  network error; NEVER carried across a child switch (remount the composer).
- **States**: pending send · failed/retry (keep the draft) · revoked recipient
  · expired access (old URL/token/reconnecting stream blocked) · stale fetch
  · destination mismatch (server 409 `learner_mismatch`). Each has helpful,
  accessible copy; no send is reported "sent to <name>" until the persisted
  destination is confirmed.
- Narrow layouts + focus behavior after switches/errors.

Permissions matrix: only care-team members (server-resolved) can be added;
retained membership is not authority to add someone new.

## 2. IEP exact-change amendment decision (ties to C06 / A08)

Backend shipped: consent request carries `linkedRecommendationId`;
`StaffConsentView` requires it for amendments; the server validates the binding
and apply-saga requires a consent bound to the exact recommendation + base
version.

UI contract:
- Show the parent **exactly which change they are deciding**: the
  recommendation, learner, current plan/version, the proposed change, the
  evidence, and the responsible decision maker.
- **States** (glyph + text + color, never color-only): requested · granted ·
  declined · expired · revoked · stale plan · waiting prerequisites · apply
  failed · applied. Each blocked state names the next authorized action.
- After the decision, refresh the correct recommendation chain and show the
  next authorized action. **Never** auto-link a historical consent, auto-approve
  a change, or add teacher approval of routine classwork.
- A plan changed during review requires a refresh without losing appropriate
  draft work.

Acceptance: staff selects recommendation → requests bound consent → parent sees
and grants THAT exact change → only that chain advances; another child /
recommendation / base version cannot borrow the consent.

## 3. Safety-case operations (ties to C07 / A09)

Backend shipped: per-recipient delivery intents to ASSIGNED responsible adults,
a recoverable drainer with honest lifecycle states, minimal content + an
authenticated detail link, operator backlog/escalation reporting.

UI contract (operator + learner-facing):
- **Operator view** clearly separates: queued · provider-accepted · delivered ·
  failed · acknowledged. Show authorized recipients, escalation deadlines and
  status **without exposing unnecessary sensitive text** (a detail link, not
  the crisis excerpt). Include the no-recipient and channel-outage cases.
- **Learner-facing wording** must give an honest support path and must NOT
  falsely promise a counselor is present or that an emergency service is
  monitoring the child unless such a service actually exists and is
  operational.

Acceptance: no screen claims an adult was contacted before delivery evidence
exists; a queued/failed case is visibly queued/failed; escalation is visible
until acknowledged.

## Cross-cutting deliverables (all three)
State/API mapping · minimal component changes · final copy (public language:
Aivo Adaptive Learning Engine) · permissions matrix · mobile/keyboard/
screen-reader behavior · scenario tests. Acceptance is tied to the ACTUAL
persisted message destination, the recommendation-consent binding, and delivery
evidence — never a component mock alone.
