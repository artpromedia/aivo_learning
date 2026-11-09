# F1 / Gate A — parent approvals, web and Expo

**Design only. Synthetic data. No production API, storage, authentication or navigation changes.**
Base: 4734b0db8 + combined-lead-4.patch (SHA256 e320cbae636de9855fc798709dbc3714f4ece68468773f144bff48f1187aefe8).

## Open the prototypes

- Web: internal design-system → Adaptive approvals → /design-system/adaptive-approvals. The existing designSystemVisible guard also protects the new route: production returns notFound unless AIVO_SHOW_DESIGN_SYSTEM=1.
- Web capture controls: ?case=<captureCases.id>&mode=default|low|ar. These are gallery-only parameters, not changes to production route contracts.
- Expo: __DEV__ **and** EXPO_PUBLIC_DESIGN_GALLERY=adaptive-approvals select the isolated gallery root at apps/mobile/index.js. Without both, the existing App is registered unchanged. Native controls cycle through the same bounded fixture states; tabs select screen groups.
- Expo web accepts the same gallery-only case/mode selectors. Web rendering approximates layout, not iOS/Android assistive technology, push delivery, OS text scaling or native safe areas.
- The fixture badge stays visible in every mode. A local confirmation selects a pre-authored confirmed fixture; it is not a server request or a saved real decision. The submitting, failure and uncertain fixtures are separately selectable, not synthetic backend timing claims.
- Gallery-local catalogs use next-intl createTranslator on web and the existing ICU formatMessage utility on native. All strings live under demo.adaptiveApprovals. Main production catalogs are deliberately unchanged; fragments remain self-contained imports.

## Screen map

| Group | Content and primary action |
| --- | --- |
| Suggestions | Confirmed pending list, type summary, from → to, Review suggestion. Confirmed empty differs from unreadable/unavailable. |
| Detail | Type-specific proposal, narrative evidence, consequence of declining, parent-required rule, parties, contextual decision controls. |
| History | Synthetic confirmed audit receipt and applied status; no success for an unknown read. |
| Notifications | New suggestion, reminder, decided-elsewhere entries, each opening its truthful detail state. |
| Policy | District-only review preview; delegation choice, step-up dependency, no fake settings save or audit receipt. |
| Care team | Recommend-to-parent or observation, required comment, synthetic durable-note receipt distinct from profile application. |

Every group is available on both platforms. No learner surface, leaderboard, shop or streak XP is added or edited.

## Decision flow and authority

1. Parent opens a pending suggestion, reads change, evidence, current-profile consequence and required parties.
2. Approve / Amend / Decline / Not now opens an inline confirmation. Cancel returns focus to the web trigger. Amend requires a visible labelled proposal; it does not directly update the profile.
3. Confirm selects a confirmed synthetic receipt. Approval is **not** application: approved copy says application pending, never “next lesson”. Only the applied fixture carries the next-lesson message.
4. Teacher delegation off: no teacher decision controls. Delegation on: only instructional-placement (delivery_level_change) permits teacher decisions.
5. Delegated teacher approval of a parent-pending suggestion still leaves the parent pending. Parent approval of a teacher-required suggestion still leaves the teacher pending. Nothing is applied while another party is required.
6. Multi-party starting fixture: parent approved, teacher waiting. A delegated placement teacher can record the remaining decision. No parent re-approval button appears for an already-recorded parent.
7. Therapist, caregiver, case manager and district admin do not receive profile decision buttons. They can open a care-team note and select recommendation or observation. No note is presented as a profile approval.
8. District admin alone can preview policy review. The preview explains that production needs existing StepUpDialog confirmation and a server audit receipt. No production StepUpDialog is invoked, no shared admin file is changed, and no save success is fabricated.

The parent-required and teacher-scope predicates are **design fixtures**, never a replacement for B4 server capabilities. All production decisions must recheck policy, consent, expiry and version.

## Policy and recovery paths

| Starting state | Route through the prototype | Production requirement |
| --- | --- | --- |
| Delegation off/on | Switch fixture policy; teacher controls appear only for placement when on. | Versioned district policy and exact authorized capabilities. |
| Multi-party pending | Parent/teacher waiting labels; no application receipt. | Aggregate party states and actor-scoped next action. |
| Someone else decided | Notification opens cross-device-conflict state; refresh/back, no decision controls. | Re-read authoritative receipt after conflict; preserve original proposal for comparison. |
| Expired | Explicit expired block; approval hidden; return to fresh suggestions. | Server expiry, expired status in web projection and policy-controlled request-new behavior. |
| Approved / undone | Parent sees undo-window explanation; confirm selects restored-profile receipt. | Window timestamp, eligible actor, rollback rules, CAS/idempotency and confirmed restored profile version. Never infer reversibility from a local clock. |
| IEP-routed | No approval controls; Open IEP handoff reveals explicit destination dependency. | Authorized team destination and durable handoff receipt. No meeting or referral is created by the preview. |
| Consent missing | Permission-style block, no decision controls, return to suggestions. | Consent scope, authorized consent-review destination and resume behavior. |
| Loading | Processing state; no confirmed counts or empty claim. | No result until successful read. |
| Read failed/unavailable | Unavailable state, retry/back. Not “no suggestions”. | Typed read failure, retry guidance, support reference. |
| Offline | Distinct offline state; no write controls, no queued success. | Explicit offline policy; revalidation after reconnect. |
| Stale | Conflict block, no deciding from stale data. | Base profile/observed versions and fresh proposal. |
| Submitting | Processing, awaiting confirmation; no success message. | In-flight exclusion and idempotency. |
| Failed | Not-saved statement and bounded retry. | Known failure only; do not reuse this state when acknowledgement is unknown. |
| Uncertain | Reconciliation-delay block. Refresh before retry; no duplicate write. | Decision-status lookup and same idempotency key. |
| Reminder | Choose tomorrow/next week; confirmed or failed reminder fixtures. | Server timezone/deadline, allowed options, durable receipt; no silent scheduling. |

## Notification entry

The synthetic preview uses the existing parser shape:

`aivo://parent/learners/learner-synthetic-01#recommendations`

Also supported today by linking.ts: the equivalent https://app.aivolearning.com/parent/learners/... URL and bare /parent/learners/... path. Mobile calls parseDeepLink and only enters detail when kind=path and fragment=recommendations. It does not dispatch a production intent or invent an individual-suggestion query parameter. B4 must supply the exact safe suggestion target and resolve it server-side, including wrong role/account, expired session, revoked learner access, expired item and already-decided recovery. New/reminder entries must not imply delivery or read acknowledgement. Notification “someone else” opens the authoritative-conflict fixture, not a pending approval form.

## Accessibility and parity

- Visible labels, semantic buttons/tabs, current navigation, forest focus on web, 44px minimum adult targets, wrapping layouts, RTL direction and no countdowns.
- Default and quiet modes use the same information architecture. Quiet mode removes decorative washes; reduced motion disables gallery transitions. No blinking, urgency animation or gamified incentives.
- Existing RecoveryState / RecoveryCard taxonomy is reused. Web scopes forest overrides around the shared recovery component. Native devices reuse RecoveryCard with secondary actions; its unmodified decorative icon/shadow/type tokens need the separate integrator styling proposal in the report. Expo web uses a gallery-local same-prop RecoveryKind adapter because the shared component calls native-only findNodeHandle and otherwise crashes on web. The adapter uses direct ref focus, truthful live regions and warm flat presentation; no shared file is edited.
- Expo loads a gallery-local JetBrains Mono v2.304 TrueType asset (SIL OFL license alongside it), using the existing expo-font dependency. No dependency or Metro configuration changes are needed. The original web WOFF2 was not a Metro-recognized asset extension; no degraded blank recovery screenshots are included as evidence.
- Production screen-reader, switch-control, on-device push, native 200% dynamic type and real authorization/write receipts are Gate B/integration validation, not claims from an Expo-web image.
- No production parity-exception matrix is edited by this unit. The native approximation and deferred backend interactions are explicitly recorded here.
