# 03 · API-field → component mapping

Contracts verified against `main` (ADR-0014, `docs/adaptive-learning/adaptive-profile-schema.md`, `docs/brain-profile-provenance.md`, `services/family-svc`).

## Readiness (Stations 1, 4)
- Endpoint: `GET /api/assessments/baseline/:learnerId/readiness` (assessment-svc, `readinessVersion: baseline-readiness-2.0`).
- UI fields: `canStart`/`canFinalize` → gate card vs unlocked card · member-level blockers + `blockerCodes` → blocker rows with one primary action · optional-pending list → Optional group.
- Rules the UI must respect: frontend never computes readiness (projection only, may overlay local sync states, never overrides canStart); baseline start 409 `baseline_prerequisites_incomplete` renders the gate card, no session row assumed; live updates via `baseline.readiness_changed`.
- Requirement editing: `baseline_requirement_sets` are immutable — Make required / Remove requirement / Waive creates version+1 (`waiver_allowed` gates the Waive action). Confirm dialogs say a new policy version is created. Optional never blocks (rule 4).

## Assessment evidence (Station 2C)
Chip ladder maps 1:1 to persisted rungs — never merge them:
| UI | Rung |
|---|---|
| "Saved just now" | local draft |
| review → Submit | local `submitted=true` |
| "Submitted · confirming" / sync banner | outbox `sync_pending` / `sync_failed` (Retry) |
| ReceiptCard | canonical row in assessment-svc |
| readiness row flips ✓ | requirement-grade completeness (instrument complete + respondent role match + ACCEPTED relationship) |
Respondent-role rule: caregiver submissions never satisfy a parent requirement; OT never satisfies `discipline_any(speech)`; partials labeled partial, never satisfying.

## Invitations (Stations 2D–E) — family-svc
Server statuses (`contribution-status.ts InviteStatus`): `PENDING · ACCEPTED · DECLINED · REVOKED` + `EXPIRED` (sweep) + relationship `suspended/reactivated` events.
| Design chip | Source |
|---|---|
| Not invited | no row |
| ◌ Sending / ✕ Delivery failed | `emailDelivery.status` overlay (BFF), not an InviteStatus |
| ◔ Sent · expires | `PENDING` + expiry date; `resendable = PENDING or DECLINED` |
| ✓ Accepted / not started / in progress / submitted·syncing / complete | `ACCEPTED` + assessment ladder above |
| — Declined | `DECLINED` (+410 on link) → if required, auto-flag Needs your decision (waive/replace) |
| ◷ Expired | `EXPIRED`; link visit → 410 `policy.denied_status_expired`, page reveals nothing about the learner |
| ⊘ Revoked / Access paused | `REVOKED` / relationship `suspended` |
| ◈ No seats left | seat check; drafted invite persisted client-side |
| ◈ Already on the team | duplicate rule: only REVOKED/DECLINED/EXPIRED rows free the slot (`collaboration.ts`) |
Mutations return 409 "Invitation already {status}" — render as state refresh, not error toast.

## Profile review (Station 6) — `GET /api/baseline/:learnerId/adaptive-profile`
| UI element | Field |
|---|---|
| Revision chip + effective date | `profile_version`, `revision_reason` (append-only; ack events carry exact version) |
| Enrolled-grade target | `target_curriculum_grade` (never lowered by any input) |
| Subject card: Target / Independent / Supported / Instructional start | `DomainPlacement.targetGrade / currentIndependentLevel / currentSupportedLevel / currentInstructionalLevel` (supported ≤ independent+1 band, clamped to target) |
| Confidence (words) + evidence volume | `confidence` 0.25→1.0 ramp — render as words, never bare numbers |
| Access adjustments | `access_profile` (13 fields; baseline may assert only measured facts — response mode/AAC/sensory are adult-sourced) |
| Prerequisite bridges | `prerequisite_gaps` |
| Source summary chips | `evidence_provenance` + provenance chip labels below |
| Band display | broad-band calibration renders as band ("Grades 3–5") — never as an exact grade |
No free-text control may mutate placements; "Add context" and "Request rebaseline" create review inputs (`revision_reason: adult_edit / rebuild`).

## Provenance & confidence (Stations 5–7)
- Chips verbatim from `SourceType` table: From parent assessment · Reported by caregiver · Reported by teacher · Recommended by therapist · Observed during baseline · Observed during lessons · From IEP · From support plan · Accessibility preference you set · From curriculum context · **AIVO inference**.
- `inferenceIntegrityProblems()` refuses dishonest provenance — UI renders what the API returns, no relabeling.
- Confidence text: High confidence / Early signal / Needs more evidence. Conflicts: safer option adopted + recorded + parent copy ("We received different information…").
- Adult source labels ↔ `AIVO_BASELINE_ITEM_MODE`: personalized (llm ok) · personalized + reviewed included (`reviewed_bank_fallback`) · adaptive reviewed set (`reviewed_bank`) · being prepared (typed unavailable, `llm_required`). Never "AI-generated" on fallback. Learners never see these.
- Lesson banner (L): `lesson_sessions` provenance (contentSource, generationMode, fallbackReason, contentHash) + `lesson.source_served`; adult "Why this lesson?" drawer; learner copy source-neutral; missing content = typed unavailable state, never a silent authored substitution.

## Brain build gates (Station 6K)
brain-svc parks `awaiting_required_inputs` with PII-safe blocker codes; separate gates = separate badges: measured profile ready · guardian reviewed (teach gate) · consent · professional review · legal IEP decision. Never show ready while any gate is unresolved; stale revision → rebuild reason shown.

## Analytics
| Brief event | Server anchor / props |
|---|---|
| adaptive_onboarding_viewed / _resumed | route + resume CTA; props: stage, taskCounts |
| parent_assessment_submitted | canonical write; props: notObservedCount, resumeCount |
| contributor_invite_started / _sent / _accepted | drawer open · outbox `relationship.invited` · accept; props: role, required, discipline |
| contributor_assessment_completed | canonical contributor row |
| official_record_upload_started / _review_completed | door choice · finalize; props: method, accepted/rejected/edited, retention. Reason codes only — never claim text |
| baseline_readiness_blocked | gate render; props: blockerCodes |
| baseline_started / _resumed / _completed | session lifecycle |
| baseline_source_resolved | item-mode provenance incl. reviewed_bank_fallback |
| profile_revision_viewed / _acknowledged | props: profileVersion (exact) |
| rebaseline_requested | revision_reason: rebuild |
| lesson_adaptation_explanation_viewed | `adaptive_explainability_events` |
| recommendation_viewed / _decided / _service_unavailable | Station 7M; props: decision, profileVersionCreated |
Privacy: no raw answers, claim text, or diagnoses in telemetry (provenance doc §14).
