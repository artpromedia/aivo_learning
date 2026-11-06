# FD-1 backend contract request (for BD-1, Claude Code)

The FD-1 frontend (web and mobile) is built and **fails closed** until the
items below ship. Claude's names win: if BD-1 picks different names, the
frontend adopts them in a follow-up and this file is retired.

## 1. Guardian-consent readiness blocker (BD-1 item 2) — SHIPPED in PR #397

Claude's BD-1 uses the same code (`BASELINE_READINESS_BLOCKER_CODES.guardianConsent`
in `@aivo/events`). The frontend also maps the `/start` 409
`guardian_consent_required` to the consent step.

- `GET /api/assessments/baseline/:learnerId/readiness` adds a blocker
  `{ code: "required_guardian_consent" }` to `blockers[]` while the learner
  has no active guardian consent (the same ledger the BFF `/start` gate reads,
  `getConsentStatus(learnerId).active`).
- While it is present, `canStart` is `false`.
- Suggested `nextActions[]` entry: `{ action: "record_consent" }`.
- No `requirementId`: the consent is not a requirement row.

Frontend consumers:
- `apps/web/src/lib/readiness/model.ts`: `GUARDIAN_CONSENT_BLOCKER`,
  `hasGuardianConsentBlocker`;
- web Readiness Center and `GateCard`;
- mobile `BaselineReadiness` and `ParentHome`.

Until it ships, these surfaces show nothing new. The consent step itself
already works (`/onboarding/baseline-adaptive?...&step=consent` on web; the
runner's consent phase on mobile).

## 2. Learner self-read of readiness (FD-1 item 3) — STILL OPEN after PR #397

Today `readAccessFor` returns `null` (403) for `role === "LEARNER"`.

Request:
- A learner may read **their own** readiness (`user.sub === learnerId`).
- The response uses a learner projection with every child-sensitive or
  adult-identifying field stripped:
  - `required: []`, `optional: []`, `blockers: []`, `nextActions: []`;
  - `canStart` and `status` are kept.
- Add a `learnerDiscovery` field to the readiness response for every reader:
  ```ts
  learnerDiscovery?: { state: "not_started" | "in_progress" | "complete" }
  ```
  - `not_started`: no baseline session exists.
  - `in_progress`: a session exists and isn't finalized (including paused).
  - `complete`: finalized.

Frontend consumer: `learnerDiscoveryReady()`. The learner hub card (web
`DiscoveryReadyCard` in `TodayGate`, mobile `DiscoveryReadyCard` in
`LearnerHome`) renders only when `canStart === true` and
`learnerDiscovery.state` is `not_started` or `in_progress`. A 403, an error or
a missing `learnerDiscovery` renders nothing.

## 3. Already working, no change needed

- Contributor readiness: teachers, therapists and caregivers already receive
  their own filtered projection (`filterForContributor`). The submitted panel
  (`ContributionNextSteps`, web and mobile) reads `canStart`, `status` and the
  contributor's own row from it.
- Mobile `accessPreferences` on `/start`: mobile now sends
  `{ responseMode?, readAloud }` exactly as the web runner does. assessment-svc
  already accepts the field.

## 4. FD-3 needs an adult read of `baseline_skill_evidence` (open)

BD-3 writes per-skill evidence, but no route serves it to parents or teachers.
FD-3 needs:
- `GET /api/assessments/baseline/:learnerId/skill-evidence`;
- grouped per subject → sub_domain;
- items `{ graphSkillId, skillName, outcome, measuredIn }`;
- each subject's `method` (`measured` | `observed` | `first_lessons`).
