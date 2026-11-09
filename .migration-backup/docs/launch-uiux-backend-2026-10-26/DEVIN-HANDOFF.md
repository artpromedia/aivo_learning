# Devin frontend implementation handoff

Repository: `artpromedia/AIVO-LEARNING-ENTERPRISE-READY`  
Backend PR: https://github.com/artpromedia/AIVO-LEARNING-ENTERPRISE-READY/pull/291  
Frontend starting branch: `codex/dashboard-backend-a204f3a`  
Required backend commit: `848c45aa6217af674d118e39dc677a51c6e774c9`  
Backend parent: `a204f3aa89726f9e92ff0acbeda6903ad4e97488` on `claude/relaxed-ptolemy-675l8d`  
Earlier audit: 26 October 2026, implementation SHA `d28e11a1eaaadc80de773dc5bd1193fcd41c7887`. Revalidate findings against the current branch.

## Implemented backend and release boundary

The backend provides authorized selected-learner task feeds, per-kind live-keyset pagination and explicit completeness, a shared exact-record action manifest, versioned/idempotent pending submission review, and durable supports-only care evidence. Shared web/native adapters and BFF forwarding are included. Backend verification: 123 focused tests plus relevant TypeScript, OpenAPI coverage and down-migration checks. This does not certify frontend behavior or deployed/device journeys. See [VALIDATION.md](VALIDATION.md).

Migration 0351 is included but has not been deployed. Use the existing migration path on disposable test storage for integration. Do not deploy production or run destructive care down/reapply tests on customer storage. The combined release still needs staging verification. Keep support observations separate from mastery, profiles, IEPs, clinical notes and claims that an adaptive plan changed.

Read [DEVIN-INTEGRATION.md](DEVIN-INTEGRATION.md) for exact API/action contracts and retry rules. In particular, partial/unknown task totals are not zero; an empty page can still have a next cursor. Show primary task actions from presence, not an exact-count helper. Preserve caller-held operation IDs and versions for uncertain write retries. No success without a confirmed durable result, and no fallback to a different learner.

## Implementation brief

### ROLE AND OUTCOME

Act as a senior product designer, frontend engineer and UI quality owner. Implement the following work packages in the existing Next.js web/platform-admin/help-center and Expo React Native applications. The outcome is a dashboard experience in which users see the right next action, open the exact learner/record, complete it, and receive truthful loading, failure and success feedback.

This is implementation work, not a request for another generic recommendations report. Revalidate every finding against the current branch, then fix the residual behavior. Keep existing implemented work. Do not replace Expo, authentication, design tokens, shared navigation, canonical IEP surfaces or the learner presentation model.

### START HERE

1. Read applicable repository instructions, package scripts, this handoff and DEVIN-INTEGRATION.md.
2. Fetch current main, claude/relaxed-ptolemy-675l8d and codex/dashboard-backend-a204f3a. Record actual SHAs and divergence. Create an isolated frontend branch from codex/dashboard-backend-a204f3a and open a stacked frontend PR targeting that branch. Do not overwrite or force-push either existing branch. Preserve backend commit 848c45aa6217af674d118e39dc677a51c6e774c9.
3. Produce a short residual-gap table: finding ID, still reproducible/already fixed/changed, evidence, owner. Do this as part of the work, then continue.
4. C1/C2/C3 backend work is implemented in PR #291. Read DEVIN-INTEGRATION.md, C3-native-detail-contract.md and ../backend-dashboard-submission-review.md before wiring actions, task pagination, submission review or care writes. Use those contracts; fixtures may unblock rendering, but final acceptance must include real HTTP/service integration. Document any newly demonstrated backend gap with a failing request/test and continue independent frontend work.
5. Deliver focused dependent PRs for D1–D5 or a clearly reviewable equivalent. Do not deploy production or alter live customer data.

### GENERAL RULES

- Reuse current tokens, RoleHomeShell, HomeKit, state components, overlay-kit, nav registry, route parity and admin dashboard view models.
- Keep learner age/support density, calm controls, adult exit safeguards, session locks and unreadable-answer behavior intact.
- Never choose a different learner/record when an incoming link fails.
- Never claim no tasks, current data, saved, sent, provisioned or completed without the corresponding evidence.
- Preserve drafts, scroll/filter state and selected context on safe refresh and recoverable errors. Clear sensitive data on confirmed access loss.
- Keep queries and native intents validated. Frontend hiding is not server authorization.
- Keep ordinary product copy understandable; show a support reference where useful, not stack traces or infrastructure details.
- No invented totals, deadlines, class schedules, mastery facts or model claims.
- Add meaningful regression tests for the failures below. Do not add tests that merely repeat implementation constants or update screenshots to hide a failure.

### D1 — COMPLETE PROFESSIONAL TASKS AND THEIR DESTINATIONS
Findings: UX01, UX02, UX03, UX04, UX10 and frontend consumption of UX11. Starting defects below describe the earlier audit; verify each against the current backend and frontend before editing.

Inspect:
- apps/web/src/components/home/contract.ts
- apps/web/src/components/teacher/TeacherHomeV2.tsx
- apps/web/src/components/therapist/TherapistHomeV2.tsx
- apps/web/src/components/caregiver/CaregiverHomeV2.tsx
- apps/mobile/src/screens/TeacherHome.tsx
- apps/mobile/src/screens/TherapistHome.tsx
- apps/mobile/src/screens/CaregiverHome.tsx
- apps/mobile/src/screens/CaregiverTasks.tsx
- apps/mobile/src/screens/TherapistGoals.tsx
- apps/mobile/src/screens/TherapistSessions.tsx
- apps/mobile/src/screens/TherapistNotes.tsx
- packages/role-tasks/src/index.ts
- services/family-svc/src/lib/role-tasks.ts
- apps/mobile/src/routeParity.ts and navigation/destinationContracts.ts

Verified starting defects:
- A teacher reviewQueue result falls through to a roster snapshot on both clients.
- Therapist accessException, goalReview and iepInput results do not get matching primary cards.
- Mobile teacher fetches the role feed but excludes its tasks from its inbox; mobile therapist lacks a corresponding professional task inbox.
- Teacher “All tasks” opens the roster; therapist previews have no complete overflow path.
- Several emitted web task paths have no matching page. Producer native screen names do not match registered destination IDs.
- Goals/sessions/notes do not consistently consume the exact record carried by incoming actions.
- Caregiver task priority reads the viewer-wide feed while the surrounding content is selected-learner scoped.

Implement:

A. A typed exhaustive primary-action presenter for reachable teacher/therapist/caregiver priority outcomes. It must select the actual task and action, not just a boolean/count. Handle unknown/unavailable source state explicitly. A compiler or behavioral test must catch any newly reachable kind that lacks a presenter. Resolve the notes-count fallback on web/native consistently; unknown must not become zero.

B. One action-resolution path on web and native. Reconcile backend action IDs with registered routes/screen IDs. Follow a primary action to the exact submission, session, note context, goal, access issue or input request. Preserve learnerId and all required record IDs in URL/native intent. Do not call navigation with unvalidated producer component names.

C. Build the missing task destination only where a current screen cannot complete the job. Inspect the actual API and existing workflows first. Teacher submission review must show the intended submission and the legitimate available actions, not a quiz editor. Therapist input must address the requested contribution and its lifecycle. Existing request/respond flows should be reused where semantically correct.

D. Explicit recovery for nonexistent, completed, stale, forbidden or revoked records. Say what happened and offer the relevant task list/home. Do not silently select the first caseload client. Check both fresh app launch and already-mounted screen entry. Preserve drafts by learner/record when navigating among valid contexts.

E. A real complete-task view or expansion. The overflow count, filters and pagination must match C2 metadata. Do not slice to eight and label the result “all.” Deduplicate a task promoted to the primary card, without removing it from the underlying task center. Preserve source ordering/urgency rules.

F. Make the caregiver scope visible and consistent. Preferred default: active learner feed, with an explicit separately labeled all-learners view if useful. If the current release chooses viewer-wide tasks, label each task learner clearly and do not visually imply the selected learner owns every task.

G. Wire successful completion to fresh task counts and visible receipts. Handle duplicate taps and concurrent completion without inventing success. The server remains authoritative.

### D1 ACCEPTANCE

Use at least two authorized learners, two professionals and one unauthorized learner/tenant:
- Every supported task kind gets a rendered primary/inbox action and opens its exact record.
- The primary kind asserted by the resolver matches the actual card, CTA and destination.
- A task for learner B never opens learner A when A was previously selected.
- Cold deep link, warm deep link, browser refresh, native background/resume and Back retain the correct context.
- Show 12+ mixed tasks: overflow reaches all; pagination does not duplicate or lose rows.
- Show enough data to exceed backend producer limits and verify honest completeness labels.
- Fail one feed source, then recover; useful data remains and no all-clear assertion appears over unknown state.
- Complete a task; refresh/reopen on the other client and verify the persisted state.
- A foreign or revoked task cannot expose its data through the route, API or cached UI.
- No emitted supported action leads to an absent route or a generic substitute screen.

### D2 — TRUTHFUL RECOVERY, FRESHNESS AND CONTEXT CONTROLS
Findings: UX06, UX07, UX08; support UX10.

A. Model each contributing dashboard source as pending/success/empty/failed/denied as appropriate. Do not treat null data or [] during loading/error as confirmed absence. Reuse existing PartialDataState/DataState/ErrorState.

B. Fix teacher inbox handling on web/native:
- Include task-feed and conversation pending/error/coverage state.
- Retry all relevant failed sources.
- Maintain healthy roster/other modules.
- Only render “nothing needs attention” when the necessary readable sources actually confirm it.

C. Add a full initial grants-read recovery state to native caregiver home. Keep no-grants, selection-required, unavailable and permission-revoked distinct. Match web’s permission-aware read guards so denied modules do not fire unnecessary reads. Preserve server enforcement.

D. Native caregiver cheers:
- Set pending synchronously before awaiting the send.
- Prevent repeated taps while the same action is in flight.
- Disable with an accessible busy/disabled state and meaningful progress feedback.
- On failure retain the destination and allow safe retry; never show Sent.
- Capture learner/thread before await. A later context switch must not rename the recipient.
- Reuse existing message idempotency support if present; report a demonstrated backend gap only if the existing transport cannot safely retry an uncertain send.

E. Replace hardcoded “just now” with a captured last-successful-read time. Age labels while the screen remains open, with restrained announcements. Use server source timestamps when available; label read time honestly when that is all the API has. No locale change, rerender or failed refresh may reset recency. Add an explicit unknown/unavailable outcome to the shared freshness vocabulary instead of defaulting unknown to just-now.

F. Repair ContextSwitcher with an established accessible select/listbox/popover pattern:
- Correct trigger-to-popup association and accessible selected value.
- Intentional initial focus, Arrow navigation, Home/End and applicable typeahead.
- Enter/Space selection, Escape close and trigger restoration.
- Logical Tab behavior and outside-click dismissal.
- Put management actions outside the option collection.
- Keep the explicit choose-a-learner state for caregivers.
- Test with long names and 200% zoom.

G. Verify large text and task-card truncation. Essential learner/obligation/deadline information must remain obtainable without pointer-hover-only tooltips. Use intentional disclosure, not smaller text.

### D2 ACCEPTANCE

- Independently delay/fail each critical source and then retry it.
- A task/message read still pending cannot produce all-clear copy.
- Grant fetch failure renders a working retry.
- Double tap a slow cheer send: one in-flight operation; failure leaves no success state.
- Advance a controlled clock by ten minutes: freshness changes appropriately.
- A locale switch preserves the original read timestamp.
- Keyboard-only learner selection works and restores focus.
- Screen-reader names include meaningful control/record context.
- Native large-text layouts retain visible actions and readable content.

### D3 — PLATFORM-ADMIN CONFIRMATIONS, OPERATIONS AND LOCALIZATION
Findings: UX05, UX12.

Inspect the shared ConfirmDialog and TenantsClient first. Drawer already uses overlay-kit; extend the shared solution.

A. Replace the dialog’s ad hoc overlay with a properly named modal, focus capture/trap/return, background isolation, scroll management and a consistent close policy. Do not leave interactive controls behind it reachable.

B. Introduce an explicit confirmation-operation result:
- succeeded: may close and refresh the relevant source.
- failed: keep reason/draft, show inline error and retry.
- step-up required/in progress: show or hand off to the existing elevation flow, without claiming success.
- pending/uncertain: communicate status and reconcile with the existing receipt/status endpoint when available.

Use the repository’s result types where possible. Do not infer success from a fulfilled void promise. Ensure tenant reactivation surfaces failure rather than silently closing. Test suspend and reactivation as separate authorization paths.

C. Reset reason/error state when the operation identity changes. Never reuse a previous tenant’s reason. Define busy close/cancel behavior explicitly. Prevent a second mutation while the first is in flight. Preserve the reason across a recoverable error on the same operation.

D. Audit every call site of this shared dialog. Preserve existing audit reason, step-up, server permission checks and operation receipts. Do not add a client-only permission scheme. Report backend work only for a demonstrated API gap; include the actual request/response and expected contract.

E. Localize the platform overview, attention, work queue, shared grid, confirmation controls and changed console labels through existing catalogs. Preserve enum keys and operation identifiers. Use active locale for numeric/date/currency display with the proper currency/unit from the API. Handle long labels and RTL direction logically.

F. Keep admin mobile cards, URL filter state, pagination, row actions and selection semantics consistent with desktop. Confirm that closing a drawer or returning from a record restores the user’s previous filter/scope.

### D3 ACCEPTANCE

- Failed tenant reactivation leaves a recoverable dialog with the entered reason.
- Pending operation cannot be duplicated by repeated activation.
- Step-up cancellation leaves the correct action recoverable and shows no success.
- Opening tenant B after tenant A starts with B’s operation state.
- Keyboard/screen-reader modal interaction and focus restoration pass.
- Permission revocation mid-dialog is handled without stale success or data leakage.
- Test success, explicit failure, network timeout and retry against real service calls in a nonproduction fixture tenant.
- English and Arabic shell/content are coherent; no untranslated changed labels or raw keys.

### D4 — CLOSE DOCUMENTED NATIVE DETAIL LIMITATIONS
Finding: UX09; the C3 backend dependency is implemented in PR #291.

Inventory every parity-collapse-ok row and nearby alias, including:
- Parent memories, this-week, plan-changes and digest.
- Teacher review queue.
- Therapist adaptive-care.

For each row, record the exact user job and decide from existing release requirements:
1. Native workflow over the same canonical reads/writes; or
2. An explicit “Continue on web” handoff when native is intentionally out of scope.

For native workflows:
- Implement an actual screen or meaningful subview.
- Consume learner, record, domain, version and query identifiers.
- Preserve empty, pending, denied and error states.
- Use shared domain APIs; do not duplicate web-local persistence.
- Update parity tables, destination contracts, app rendering, navigation/deep links and tests together.

For web handoffs:
- Tell users what is available and why the destination changes.
- Preserve requested learner/record/filter via a validated URL.
- Use the existing secure sign-in/return mechanism; never put access tokens in URLs.
- Provide a clear return route and verify cancel/back.
- Do not silently open a generic native page or a different learner.
- Record the limitation in launch-facing capability copy if the capability is advertised.

Acceptance must prove a parent following a digest link reaches the requested digest or its explicit web destination; the same applies to review and care workflows. A route-table string alone is insufficient evidence.

### D5 — RUN THE FULL DASHBOARD VISUAL AND JOURNEY QUALITY GATE
Findings: cross-surface verification; use the required surface inventory below.

Generate a maintained inventory from current routes/nav registries and mark verification per surface, not just per app.

Required families:
- Learner, parent, teacher, therapist and caregiver web/native homes.
- District, school and SPED admin homes.
- Platform overview for each supported operator role and high-risk console actions.
- Staff IEP teacher, provider and case-manager homes.
- Family IEP home/consent journey.
- Help-center admin.
- Routes/screens changed by D1–D4.

For each applicable surface exercise:
- Populated data with realistic synthetic names, long labels and large lists.
- True empty state.
- Initial loading and non-destructive refresh.
- One-source partial failure; full failure; retry.
- Denied/revoked permission and expired session.
- Active learner/context switch during a slow request.
- Relevant pending/success/failed/uncertain mutation.

Visual/accessibility conditions:
- Web widths 320, 390, 768, 1024 and 1440; zoom 200%; tablet portrait/landscape.
- Native phone/tablet, keyboard open, safe areas, large accessibility text.
- English, an expansion-heavy locale and Arabic RTL.
- Keyboard-only interaction, reduced motion, VoiceOver and TalkBack on the supported test devices.
- Measured contrast/targets, visible focus, correct landmarks/headings and no obstructed primary action.
- Chart values have accessible text/table alternatives; status is not color-only.

Use synthetic fixtures for snapshots and state permutations. Keep production code free of demo fallbacks. At least one task of each supported kind must run through browser/native transport to real authorized services and persistent test storage. Mocked component tests do not substitute for this.

The existing admin-dashboard-visual test intentionally captures not-configured states. Retain it and add populated/error/mutation coverage where missing. Do not mask primary content, blindly increase screenshot tolerance or update baselines without inspecting the diff.

Record actual screenshots and traces by source SHA. Use a concise artifact index and test command results. Treat unavailable device/runtime access as unverified, never pass. Keep working on accessible independent checks and report precise limitations.

### FINAL DELIVERY

Provide:
1. PR/source refs and exact combined SHA.
2. UX01–UX12 closure table, including intentional release limitations.
3. Contract compatibility with backend PR #291 and DEVIN-INTEGRATION.md.
4. Actual test commands/results; separate UI mocks, service integration and device checks.
5. Synthetic-data desktop/phone/tablet/RTL captures and critical journey traces.
6. Remaining risks and rollback notes for changed routes/contracts.
7. A launch recommendation bounded by the evidence. No “all dashboards passed” claim without the completed matrix.

