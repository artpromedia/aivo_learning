# Replace the learner experience in Aivo

**Decision requested**  Approve the existing-component inventory, the 13 implementation slices below and the scope of the first staging pilot. Seek separate decisions for the server work listed later. The first deliverable is one learner completing a real Nova lesson across web and mobile, with saved work that survives a device change.

The [Studio](../Prototype/index.html) sets the look. The [learner master brief](../Prototype/gate3b/Aivo-Learner-Master-Brief.txt) sets the behavior. The [implementation evidence](Evidence.md) tells the team what was found in the code. Use the [screen map](learner-integration.csv) to assign individual surfaces. Reviewers should use the [acceptance matrix](Acceptance.csv) to record results, build revisions and evidence.

## 1. Draw the replacement boundary

| Preserve | Extend | Keep in the review build |
| --- | --- | --- |
| Authenticated learner, Guardian PIN, organization and family permissions | Responsive home, plan, tutor landing, Studio and My work on both clients | Sample PINs, identity pickers with fictional accounts and role switches |
| Tutor registry, entitlements, subject placement and support settings | Common design tokens, register-aware text, approved artwork, speech and input controls | Fixed Alex profile, hardcoded tutor list, decorative lesson choices and demo timers |
| Lesson preparation, versioned contracts, feedback, attempts, save and resume, focus lock, adult receipts | Validated display models for both current delivery paths and new templates after approval | Local scoring, browser-only completion, reviewer menus, example answers, simulated notification outcomes |
| Existing routes, deep links, older lessons, assignment IDs and ordered work | Route-level choice of experience and parity on native devices | Hosting configuration and standalone review page routing |

A full learner replacement covers what the learner sees after entry, including deep links, interrupted activities and returning to an adult. Login, parent, teacher, therapist and caregiver changes have separate contracts. A learner rollout must leave those permissions and routes intact. The school administration console, platform control plane and public website require their own specifications.

## 2. Wire one experience to two existing lesson paths

1. Start from the latest main. Recheck repository instructions, current owners, flags and open work. The original brief proposes `feat/learner-experience-v2` and a draft after slice 1. Confirm branch availability and the current release process before using it. Record the exact revision. Reconcile the inventory before implementation approval.
2. Use the existing `learnerExperienceV2` control. It already affects server projections. Inspect how each environment resolves it before making changes. Propose one server-resolved eligibility decision for the authenticated learner and compatible client. Reuse the existing signed-in bootstrap if it carries this information. If a new response field is needed, submit that contract for approval. Fail closed to the current experience on missing capability. A public build flag or client query parameter cannot authorize a cohort.
3. Resolve the decision before mounting Home, a deep link or a resumed session. Keep the decision stable for the duration of an activity. Avoid briefly rendering both experiences or starting two lesson requests. Keep the current client working when the flag is off. A small development harness can exercise an incomplete slice. Enable a staging cohort only when every reachable route has a safe, tested outcome.
4. Bind Home to the existing Today and learner data. Use the real first name, entitled tutors, current plan, saved attempt and artwork mapping. Derive card order and status from the response. When data is missing show an empty, preparing, retry or offline state. Do not invent “Share a sandwich,” an estimate or a completion badge.
5. Keep the tutor stage and assigned Studio sequence distinct. Let their existing clients own data fetching, identity, checks, support, retries and idempotency. Extract shared presentation state and intent types in packages. Render semantic HTML on the web and native accessible views on mobile. Keep the same progress, focus and completion rules across both. Never mount the static site inside the app.
6. The prototype presents six visible beats. Bind the eight server slots to these beats using [slots.csv](../Reference/Activities/slots.csv). Preserve the stored order, slot identifier and contract version, including older lessons. Only a server receipt can move progress forward. Rehydrate saved work after reconnect and a different device sign-in.

| Surface | Existing web entry | Existing mobile entry | Integration decision |
| --- | --- | --- | --- |
| Today and Home | `apps/web/src/app/learner/(app)/page.tsx` and `TodayGate.tsx` | `apps/mobile/src/screens/LearnerHome.tsx` | Replace signed-in presentation. Keep redirects, eligibility and plan data. |
| Tutor lesson | `/learner/stage/[tutorId]` and `LessonShellClient` | `TutorStage.tsx` | Render the prepared lesson from its current session and lesson-shell flow. Keep objective and focus enforcement. |
| Assigned sequence | `/learner/studio/[occurrenceId]` and `StudioSequenceClient` | `StudioSequence.tsx` | Preserve occurrence resolution, assignment identity and the lesson-studio API. |
| Work, retry and return | Existing artifacts, work and session routes in the screen map | Same destinations in native navigation | Advance once. Retrieve the saved artifact from the server. Support stale responses, app restart and deep links. |

For assigned sequences, use `apps/web/src/lib/studio-slices/api.ts` and the mobile adapter in `apps/mobile/src/lib/studioSlices/api.ts`. The web API prefix is `/api/bff/learning/api/learning/lesson-studio`. POST prepare, delivery, work (read), check, journey (read) and journey/advance. PUT work to save. Use each operation only when the sequence requires it. Do not send a tutor-stage session through the sequence API or call the internal service-only route. The UI displays the result returned by the server and never receives raw keys.

## 3. Deliver in the order requested in the design brief

| Slice | Delivery owner | Demonstrable result |
| --- | --- | --- |
| 1 | Design system and both client leads | Map [tokens](../Reference/Visual/design-tokens.json) to `packages/design-tokens`. Implement heading, tutor identity, primary button, card, icon control, focus state and disabled/loading variants. Compare a real Today card at all four frames. |
| 2 | Web and mobile navigation | Implement Home, Plan, Tutors and My work in the app frame, single-action help and adult handback. Keep canonical routes and deep links in the navigation registry. |
| 3 | Web and mobile lesson teams | Add the Studio frame to both hosts. Render an existing authorized lesson, support, save, pause and resume. Keep the stage free of unrelated navigation. |
| 4 | Design and content engineering | Map real world and tutor assets with licensing, text alternatives, contrast and a neutral fallback for optional decoration. Block an invalid instructional asset before delivery. |
| 5 | Lesson services, AI validation and clients | After approval, implement one registered version at a time across content validation, generation, both renderers, accessible equivalents, work input and checks. Test invalid and unsupported versions. |
| 6 | Planner and reserve content owners | After approval, enforce the selection budget after access substitutions. Keep v1 readers and serve only supported versions to each client. Preserve existing reserves, in-flight sessions and keys. |
| 7 | Tutor teams and QA | Verify real Nova, Sage and Harmony sessions with persistence and failure handling. Start with Nova before expanding. Demonstrate the same work on another device. |
| 8 | Remaining tutor owners | Expand to the other eleven tutors through the authoritative roster. Require reviewed examples, allowed bands and supported responses by tutor. |
| 9 | Homework team | Route the learner to the correct subject. Demonstrate a parallel example, appropriate help and recovery. Do not solve the submitted homework for the learner. |
| 10 | Learner product teams | Finish Home, Plan, Tutors and My work including multiple assignments, no plan, completed items, interrupted work and artifacts. |
| 11 | Access, family and assessment teams | Complete learner PIN, setup, Discovery, entry and review checks. Confirm the signed-in adult and consent boundary. |
| 12 | Learner product teams | Complete classwork, quizzes, projects, voice practice, recognition, settings, Calm corner and exit. Cover microphone denial and safe transitions. |
| 13 | Accessibility, localization and QA | Repeat the whole journey for all registers, languages, supports and devices. Verify classroom and home contexts. Apply accessibility from slice 1 onward. |

Use `packages/billing-entitlements/src/tutors.ts` for tutor identity and `packages/lesson-shell/src/registry.ts` for shell behavior. Place common logic in shared packages and verify mobile aliases. Localize all copy, including errors and accessible names. Compare early (5–7), middle (8–11) and teen (12+) presentation independently of instructional level. Keep grade, placement rationale, diagnosis, scores and answer material out of the learner projection.

## 4. Define the first proof

**Nova, from Home to My work.** Use a synthetic authorized staging learner with a real plan and an existing supported activity. Begin with the current contract to isolate presentation and resumption. Then prove the proposed interaction with an approved contract. The design's “Count to five” example is the smallest useful starting point. Its new ID is `place-on-a-line@1`. It also needs `put-in-order@2`, `sort-into-groups@2` and `look-back@2`. The fraction example additionally needs splitting and sharing behavior. Do not claim parity on the strength of the home screenshot.

- Start from the actual next assignment on web. Confirm exactly one active session. See the tutor, step, speech controls and reachable help. Try tap-to-place, keyboard, switch and an alternative to dragging.
- Save an incomplete response. Resume from the same authorized account on iOS or Android. Confirm the same objective, instance, position, support settings and work. Repeat from native to web.
- Submit the check, interrupt the response, reconnect and reconcile. Confirm exactly one accepted attempt, one progression and the expected saved artifact in My work. An unrelated account cannot read it.
- Exercise strict Focus mode and ordinary exit independently. A guardian must be able to act on a real release request. Simulate missing audio or an unavailable service, and test loading, expired sessions, offline work and an unsupported version.
- When preparation returns `lesson_gate_failed` or `objective_drift`, preserve the safe error and correlation reference for operators. Apply existing bounded retry or approved reserve behavior. Never pass the gate by changing the skill, lowering the task or manufacturing success.

## 5. Decisions for backend and curriculum owners

Submit each extension with a compatibility plan and test before changing the backend. See [template diff](Template-crosswalk.csv), [example dependencies](Example-dependencies.csv) and [proposed schemas](../Reference/Activities/registry.json).

| Decision | Required proof |
| --- | --- |
| How to resolve viewer eligibility and client capability | Both apps respect the same server decision. Old clients can still prepare, render and resume a supported version. |
| How to add the proposed tags to `packages/lesson-shell`, content-pack and the AI service | A closed registry, safe display projection, schema and asset validation, allowed tutor and band, evidence-preserving inputs, deterministic keyed check where applicable, feedback, generator support and negative tests. Never expose the answer key. |
| How to keep at most two selection demands in eight slots | Count after alternatives. A two-at-a-time display setting affects visible options only. Retain the skill and evidence type, the same action through scanning or tap-to-place, and a fresh independent check where required. If impossible, report the design gap and keep the approved legacy route available. |
| Whether K–5 Spark may use prediction or results reading | Eight slots in five examples need a band decision. Review [band proposals](../Reference/Activities/band-proposals.json) or redesign those slots within current constraints. |
| How Muse handles technique | The supplied examples are unscored but use a keyed template in slot 7. Preserve unscored reflection. A separate technique check requires a decision. |
| How placement policy should vary by environment | Confirm rendered policy and bank, subject isolation, adult consent and psychometric approval separately. A UI change must never silently migrate placement. |

Keep providers, generation flags, evaluation gates, mastery policy, safety routing, permissions, database schema and production flags out of the visual change. An implementation request for any of them requires explicit review.

## 6. Adult and access work can proceed as a separate design track

Use [account flows](../Reference/Access/flows.csv), [permissions](../Reference/Adults/permissions.csv) and [service questions](../Reference/Adults/Backend-dependencies.md). Treat each action as an authenticated read or mutation. Recheck the active relationship and scope on the server for every view, save, download and retry.

- **Entry and PIN.** Preserve email-first entry, actual provider availability, verified invitation recipients, adult reauthentication and learner profile eligibility. Prove expired, consumed, signed-out and retried states. Remove demo success controls.
- **Parents and schools.** Preserve the authorized home school and guardians, exact sharing receipt, school review and idempotent approval. Verify stale retries after a later school change. A new school link must not silently grant general staff access.
- **Teachers and caregivers.** Limit views to current assignments and authorized fields. Revoke a relationship mid-session and prove a new read and action are denied. Explain a denial without revealing learner details.
- **Therapists and Discovery.** Keep authorized goals, measured subject evidence and review decisions intact. The checked therapist create route rejects a supplied IEP goal link. Do not turn a proposed link into a successful UI action without a supported contract.

## 7. Release and rollback

At each slice, run the repository's lint, typecheck, test, build, design-system, localization, journey inventory and mobile parity checks. The root commands at the reviewed revision are `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`, `pnpm ci:design-system`, `pnpm i18n:audit`, `pnpm journeys:inventory` and `pnpm check:mobile-web-parity`. Regenerate inventory for changed routes with `pnpm journeys:inventory:write` and inspect the diff. Run the native app's own lint, typecheck, tests and release-device journeys separately. Attach results, screenshots, traces and any limitations. Mark a skipped prerequisite as unverified.

Collect web, both tablet orientations and phone captures for English and Arabic. Compare against [dimensioned frames](../Prototype/gate3/redlines.html). Verify assistive input, clear focus, 64 px learner targets, text reflow, reduced motion, private information boundaries and the talk board in its communication language. Obtain design sign-off and full staging evidence before a controlled rollout. Resolve production checks independently.

If the pilot loses work, leaks data, admits an unauthorized user, changes skill, blocks access input or regresses a required journey, stop widening eligibility. The release owner should remove the pilot assignment or revert the approved deployment. Preserve records and the readers needed to resume any already-issued versions. Test previously started work in both directions. Keep old screens until staging sign-off, older client compatibility and an independently reviewed removal change.
