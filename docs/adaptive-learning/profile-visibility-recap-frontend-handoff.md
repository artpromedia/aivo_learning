# Profile Visibility & Recap — frozen backend contract for the frontend (Prompt 2)

Status: **frozen** for Prompt 2 (learner, parent and teacher frontend, web + mobile).
Backend branch: `claude/gallant-lovelace-oesmo8`. Every shape below is produced by
the server today and pinned by tests; every example payload is a **server-produced
fixture** in [`fixtures/profile-visibility-recap/`](fixtures/profile-visibility-recap/)
(ids and timestamps normalized; regenerate with
`AIVO_WRITE_HANDOFF_FIXTURES=1` — see §10).

Types are exported from the workspace packages; import them, never re-declare:

| Package | What it exports for you |
|---|---|
| `@aivo/lesson-shell` | `PrepareLessonResponse`, `AnswerResponse`, `LessonSupportsWire`, `LessonSupportWire`, `clientCapabilitiesSchema`, `supportDeliveryReportSchema`, `SupportDeliveryReportResponse`, `SupportReconcileResponse`, `answerPinsSchema`, and the whole **adult oversight** contract (`SubjectOversight`, `LearnerOversight`, `OversightSection`, `OVERSIGHT_OUTCOMES`, `OVERSIGHT_OUTCOME_STATE`, …) |
| `@aivo/lesson-media` | `LessonExplainerDescriptor` (quick), `ExpandedExplainerDescriptor`, `ExplainerRenderInfo`, `EXPLAINER_RENDER_STATES`, `ExplainerRendition`, `EXPLANATION_PURPOSES` |
| `@aivo/pedagogy` | support vocabularies: `SUPPORT_KEYS`, `SUPPORT_CATALOG` (labels), `CLIENT_CAPABILITIES`, `CLIENT_SUPPORT_DELIVERY_STATES`, `SUPPORT_UNAVAILABLE_CAUSES`, `SUPPORT_RECOVERY_ACTIONS`, `SUPPORT_READINESS_REASON_CODES` |
| `@aivo/aivo-intelligence-contracts` | `CHAT_SAFETY_REPLY`, `screenLearnerMessage` (shared learner safety route) |
| `@aivo/ui-state-contracts` | `PrepareStatus` now includes `support_unavailable` → UI state `service-unavailable` |

Version identifiers you may see and should log, never branch UI copy on:
`support-requirements/1`, `support-readiness/1`, `support-conformance-policy/1`,
`lesson-instruction-contract/2`, `subject-access-policy/1`,
`lesson-explainer-expanded/1`, `deterministic-video-renderer/1`, `adult-oversight/1`,
`learner-safety-route/1`.

---

## 1. Three facts that must stay separate in the UI

1. **What support is required/recommended** (approved profile → support plan).
2. **What was delivered** (server-verified, client-*claimed*, adult-attested, or unverified).
3. **What the learner demonstrated** (evidence: independent vs helped; access barriers
   are never misses).

A device report is a *claim*. It can open/close an access barrier; it can never change
profile status, certify correctness or move mastery. An unavailable modality is never
described as a learner weakness.

---

## 2. Learner: prepare / resume / answer

### 2.1 `POST /api/learning/lesson-shell/prepare`

New optional body fields (strict; unknown capability keys → `400 invalid_client_capabilities`):

```ts
clientCapabilities?: { tts?: boolean; audio_output?: boolean; captions?: boolean;
  speech_recognition?: boolean; switch_scan?: boolean; aac?: boolean; keyboard?: boolean;
  video_playback?: boolean }            // absent key = "not declared", never "false"
supportAttestations?: SupportKey[]      // ADULT callers only (an adult provides the support);
                                        // ignored for a learner token
```

Declare what the device can actually do. If you cannot tell, omit the key — the
server records the support as `ready_unverified` and asks for it in
`supports.capabilityReportRequested`.

New prepare status **`support_unavailable`** (recoverable, *no session created*):
a REQUIRED support cannot be delivered on this device/task. Body carries
`supports` (readiness `blocked_recoverable`, `recoveryActions`) and
`stateContext.reason = "required_support_unavailable"`. On resume it also carries
`resume` + `sessionId` (saved work untouched, clock not resumed).
Web gate card already wired (`LessonStateScreen` → "Let's get your helper working",
retry + back, 10 locales). **Mobile does not handle this status yet** (its state
table is local) — add it.
Fixtures: `prepare.support-unavailable`, `prepare.ready.required-read-aloud`,
`prepare.ready.none-on-file`, `prepare.ready.unverified-capability`,
`prepare.ready.adult-attested-equivalent` (same topic — Nova comparing fractions —
under different profiles: none on file vs. required read-aloud).

`PrepareLessonResponse.supports: LessonSupportsWire` (present on ready / resume /
support_unavailable):

| field | meaning / UI use |
|---|---|
| `revision` | support-plan revision; echo it in `support-delivery` reports and `answer.pins.supportsRevision` |
| `governingProfileStatus` | `approved` \| `none_on_file` |
| `readiness.status` | `ready` · `ready_with_equivalent` (an approved equivalent stands in) · `ready_unverified` (planned; device not declared) · `blocked_recoverable` |
| `readiness.reasonCodes` / `recoveryActions` | stable codes (§7) — map to copy; never show raw |
| `supports[]` | `key`, `level` (`required`/`recommended`/`learner_selected`), learner-safe `label`, `fadeable:false`, `taskValidity` (`valid`/`declared_change`/`not_applicable`), `state`, `route`, `verification`, `equivalent` |
| `compatibleResponseMethods` | required input method first — offer these, never hide the required one |
| `capabilityReportRequested` | capabilities to declare/report |
| `unmappedRequiredSupport` | an approved required support the catalog cannot map (adults review it); learner UI shows nothing extra |

Required supports **never fade** with scaffolds. `renderProfile` flags already
include every required render support (e.g. `chunking`, `largeText`) even if the
brain copy lacks them — render from `renderProfile` as today.

### 2.2 `POST /api/learning/lesson-shell/:sessionId/support-delivery`

Body (`supportDeliveryReportSchema`, strict): `{ supportKey, state:
"presented"|"used"|"unavailable"|"restored", cause? (required iff unavailable),
stepId?, supportsRevision, clientEventId, surface? }`.

| response | when |
|---|---|
| `200 SupportDeliveryReportResponse` | accepted (`duplicate:true` on replay of the same `clientEventId`; `stale:true` when `supportsRevision` is older — recorded, not applied) |
| `400` | schema (missing cause, unknown key) |
| `409 support_plan_not_evaluated` / `support_not_in_plan` / `client_event_id_collision` | report does not match the session's plan |

When a REQUIRED support is reported `unavailable`, `recovery.state =
"support_unavailable"` and `activeBarriers` lists it: show a calm recovery (retry,
adult help, switch response method, save & exit). Report `restored` when it works
again. Fixtures: `support-delivery.unavailable`, `support-delivery.stale-revision`.

### 2.3 `POST /api/learning/lesson-shell/:sessionId/answer`

Optional `pins: { supportsRevision?, planVersion?, profileRevisionId? }` — send what
the attempt was made under (offline queue!). An old pin is accepted and stays
attributable (`staleRevision` recorded server-side). Fixture:
`answer.offline-stale-revision-pin`.

While a required support is down, a graded answer returns **`result:"recorded"`,
`validity:"access_barrier"`, `countsTowardMastery:false`, `masteryDelta:0`,
`advance:false`, `accessBarrier:{ supportKeys }`** — the learner stays on the step;
it is not a wrong answer. Fixture: `answer.access-barrier`.

`AnswerResponse.practice` = `"guided"` on an item an explanation narrated (P24).

### 2.4 `POST /api/learning/lesson-shell/:sessionId/reconcile`

Call at a safe boundary (resume, between steps after a long pause, app foreground).
Body `{ clientCapabilities?, supportAttestations? }`.
`200 SupportReconcileResponse` (`profileRevisionChanged`, new `supports`,
`invalidatedMedia`, `workPreserved:true`) · `409 profile_authority_withdrawn`
(`workPreserved:true`; stop new adaptive processing, keep saved work visible) ·
`503 profile_temporarily_unavailable` (retryable; the plan in force stays).
Fixtures: `reconcile.revised-profile`, `reconcile.authority-withdrawn`.

---

## 3. Explanations and media (P21–P28)

Nothing here is a gate: the lesson is usable before, during and without any
explanation. Never show a spinner that blocks practice; never fabricate media.

### 3.1 Quick preview (v1, unchanged + `render`/`media`)

`prepare.explainer` / `GET …/:sessionId/explainer` → `LessonExplainerDescriptor`.
In video mode it also carries:

```ts
render?: { status: "not_requested"|"queued"|"running"|"quality_check"|"ready"|"failed"|"cancelled"|"retired"|"unavailable";
           reasonCode?: string; pending: boolean; narration: "synthetic_voice"|null }
media?: ExplainerRendition[]   // ONLY when render.status === "ready"
```

`pending:true` → poll the GET (e.g. every 10–20 s while the card is visible) and
keep the storyboard + transcript usable. `failed`/`unavailable`/`cancelled` →
storyboard + transcript only (no error banner needed). Always label the narration
as a computer voice (`narration:"synthetic_voice"`); no avatar may imply a live person.
Fixtures: `explainer.quick.render-queued`, `…render-ready`, `…render-failed`,
`…render-unavailable-quota`.

### 3.2 Expanded / recap / reteach

`POST /api/learning/lesson-shell/:sessionId/explainer/expanded`
`{ purpose: "preview"|"recap"|"reteach", focusStepId? }` (reteach requires the
failed check's `focusStepId`) → `{ expanded: ExpandedExplainerDescriptor | null, reason? }`.
`GET …/explainer/expanded?purpose=&focusStepId=` reads it back (resume / poll).

| `expanded.status` | UI |
|---|---|
| `ready` | offer it (optional). `format`: `expanded` (180–300 s) or `targeted` (reteach, 45–300 s). `sections[]` = learner-controlled chapters; `transcript`, `keyIdeas`, `language` (actual narration language), `render`/`media` as §3.1 |
| `not_applicable` | don't offer (`reasonCode` e.g. `insufficient_reviewed_content` — never padded) |
| `unavailable` | don't offer (e.g. `support_plan_changed` after a reconcile) |

`narratedStepIds` are now **guided practice** for this session (server-enforced);
the request itself exposes them, so only request when the learner asks or you are
about to show it. `extensionReview: "draft_pending_review"` is adult/operator data —
never show it to learners. Engagement events: the existing
`POST …/explainer/events` accepts the expanded asset's `explainerId`; skipping is
neutral; nothing is evidence. Errors: `400 invalid_purpose|focus_step_required`,
`404 unknown_step`, `409 not_a_lesson_shell_session`, `409 explainer_not_assigned`
(events for an asset not bound to the session). Fixtures:
`explainer.expanded.preview-ready`, `…render-ready`, `…recap-not-applicable`,
`…detached-support-plan-changed`.

### 3.3 Media delivery

`GET /api/learning/lesson-shell/:sessionId/explainer/media/:renditionId` — use the
`endpoint` from `media[]` verbatim (never build URLs). Authenticated +
relationship-checked; supports single `Range` (`206`, `416` with
`content-range: bytes */size`), `ETag` / `If-None-Match` (`304`),
`cache-control: private, max-age=300, must-revalidate`, `x-content-sha256`.
`410 rendition_retired|rendition_expired|rendition_missing` → drop the media,
keep the storyboard. Rendition kinds: `mp4` (1280×720), `low_data_mp4` (640×360),
`audio` (m4a), `poster` (png), `captions` (`text/vtt`, synced to the audio),
`transcript` (json). Offer captions on by default when required; the transcript
and storyboard are the no-audio/no-video path.

Renderer capabilities (frozen for this release): narration **English only**
(`libflite`/`slt`). Non-English assets → `render.status:"unavailable"`,
`reasonCode:"language_unsupported"`; Lingua (target-language) explanations →
`target_language_voice_unqualified` (storyboard/transcript + device voice only).
UI locale never changes the narration language — show `language` honestly.

---

## 4. Adults: oversight read model (`adult-oversight/1`)

Authorization: guardian, caregiver, teacher, therapist (canonical relationship
gate). A learner's own token → `403 relationship_required`; unrelated same-tenant
adult → `403`; other tenant → `404 learner_not_found` (envelope
`{ error: { code, message, retryable } }`). Never render a refused read as empty.

| route | returns |
|---|---|
| `GET /api/learning/learners/:learnerId/oversight` | `LearnerOversight`: `subjects` (section of `OversightSubjectCard[]`, all 14 tutors) + `corrections` (section; `pending`/`applied` with the adult explanation) |
| `GET /api/learning/learners/:learnerId/oversight/:tutorSlug` | `SubjectOversight` (below) |
| `POST /api/learning/learners/:learnerId/oversight/:tutorSlug/review-requests` `{ gapId }` | `201 opened` · `200 merged` · `503 unavailable` (nothing claimed) · `409 gap_not_open` · `409 gap_has_own_review_path` (+`reviewPath`) · `503 oversight_facts_unavailable` |
| `GET /api/learning/classes/:classroomId/oversight/exceptions` | teacher of record / co-teacher: `ClassOversightExceptions` (roster order, never ranked; `unavailable[]` lists learners whose facts failed to load) |

**Every section is an `OversightSection<T>`** = the existing `SourceEnvelope`
(`{ state: DataState, data, asOf?, reason? }`) + `retry?`. `reason` ∈
`no_data` · `insufficient_evidence` · `unavailable_support` · `partial` · `stale` ·
`service_unavailable` · `unauthorized` (absent = ok); `state` follows
`OVERSIGHT_OUTCOME_STATE` (`live`, `not-run`, `not-enough-evidence`, `degraded`,
`partial`, `stale`, `unavailable`). `service_unavailable` always has `data:null`
and `retry:{retryable:true, afterSeconds:30}` — show "couldn't load, retry", never
zero progress. Use `@aivo/adaptive-states` `dataStateTone`.

`SubjectOversight` sections:

- `objective` — objective text, standards, bound skill, `targetStatus`
  (`validated|bridge_only|unresolved`), `bridge`, `teacherPin`, and
  `contentServed` (session, template id/version/title, content source, served role,
  `contractVerdict`).
- `supports` — `profileStatus`, `profileVersion`, `pendingRevision` (does NOT
  govern yet — say so), `readiness`, `items[]` (`key`, `label`, `level`,
  `authority` = `school_plan|family|care_team|teacher|baseline|system|learner` or
  **`null` when trimmed for this audience**, `outcome` =
  `delivered_verified|delivered_reported|equivalent|unverified|unavailable|not_applicable`,
  `lastReport` (device claim, label it), `equivalent`), `unmappedRequired`,
  `latestDecision` (prepare/resume/reconcile readiness record — includes refusals
  that created no session), `accessBarriers`.
- `evidence` — `independent[]` vs `helped[]` skill lines, `counts`
  (`independent/guided/supported/accessBarrier/unscored`), `confidence`,
  `lastEvidenceAt`, `ageDays`, `freshness` (`fresh|aging|stale|none`),
  `uncertainty[]` codes (`few_observations`, `evidence_aging`, `evidence_stale`,
  `access_barriers_excluded`, `mostly_helped`, `no_independent_demonstration_yet`).
- `adaptation` — `reasons[]` (audience-specific stored summaries), `nextAction`
  (`kind` + i18n `labelKey` + `owner`), `nextChecks[]` (`scheduled:false` always —
  planned, not scheduled).
- `gaps` — `OversightGap[]` (`support_unavailable`, `access_barrier`,
  `unmapped_required_support`, `support_conflict`, `content_gap`,
  `contract_unverified`, `profile_pending_review`, `profile_unavailable`), each with
  a `reviewPath: OversightAction`.
- `recap` — `countsAsLearningEvidence:false` always; items (quick preview,
  expanded preview, recap, reteach) with offered/not_applicable/unavailable +
  playback ledger. Render it apart from progress.
- `actions[]` — real routes with `permitted` for THIS caller, `requiresApproval`,
  `amendsProfile:false`. Family: `view_profile`, `request_profile_change`
  (assessment-svc acknowledge `changes_requested`). Teacher: `pin_objective`,
  `assign_practice`. School roles: `review_profile_revision`. Show non-permitted
  actions as "who can do this", never as enabled buttons.

Trimming: teachers see `authority:null` for family/care-team-sourced supports (they
still see the support is required); no raw clinical data, IEP text, documents,
provider prompts or other learners' facts appear anywhere.
Fixtures: `oversight.list.no-data`, `oversight.subject.no-data`,
`…insufficient-evidence`, `…stale`, `…unavailable-support`,
`…service-unavailable`, `…family-supports-delivered`, `…teacher-view`,
`oversight.unauthorized`, `oversight.review-request.opened|unavailable`,
`oversight.class-exceptions`.

---

## 5. Chat / homework safety (all channels)

Safety language in a learner's own words always gets the deterministic
`CHAT_SAFETY_REPLY` — in-lesson chat (web `/api/brain/:learnerId/turn`), tutor chat
(`POST /api/tutor/session/:id/message`) and homework helper
(`POST /api/tutors/homework/session/:id/message`). Service chats answer
`{ response: CHAT_SAFETY_REPLY, safetyRoute: true, learnerId }`; the web BFF records
the adult notification and serves the same line itself if tutor-svc is down. Render
`response` as the tutor's message; do not add copy implying an adult is present.

Homework/tutor chat and agent session open now answer the governed-profile
outcomes: `409 profile_authority_withdrawn` (`workPreserved:true`, no new
processing) and `503 profile_temporarily_unavailable` (`retryable:true`);
homework model failure → `503 homework_chat_unavailable` (`retryable:true`).

Web transport: `dual()` no longer falls back to the web-local mirror on a
learning-svc **typed** 502/503 (`details.code`, e.g.
`profile_temporarily_unavailable`, `lesson_generation_unavailable`) — show that
recovery; the mirror plans without the governing profile.

---

## 6. Support classifications (frozen)

| key | learner label | channel | client capability |
|---|---|---|---|
| read_aloud | Words read aloud | renderer | tts |
| extended_time | Extra time | timing | — |
| captions | Captions on audio and video | media | — |
| audio_description | Pictures described in words | media | — |
| large_text | Larger text | renderer | — |
| high_contrast | High contrast | renderer | — |
| reduced_motion | Calm, low-motion screens | renderer | — |
| chunking | One step at a time | renderer | — |
| simplified_language | Simpler wording | renderer | — |
| visual_supports | Picture supports | renderer | — |
| reduced_choices | Fewer answer choices | renderer | — |
| breaks | Breaks when needed | renderer | — |
| switch_access | Switch access | input | switch_scan |
| aac | AAC to answer | input | aac |
| keyboard_input | Typing instead of writing | input | keyboard |
| speech_to_text | Speaking answers | input | speech_recognition |
| scribe | An adult records the answer | input | — |
| calculator | Calculator | tool | — |
| manipulatives | Hands-on objects | tool | — |
| graphic_organizer | Graphic organizer | tool | — |

Delivery states the client reports: `presented`, `used`, `unavailable`, `restored`.
Unavailable causes: `tts_failed`, `audio_output_unavailable`,
`speech_recognition_failed`, `recognition_ambiguous`, `input_device_unavailable`,
`network_failure`, `media_failed`, `other_system_fault` (access/system facts only).

## 7. Error / recovery mapping

| code | where | learner UI | adult UI |
|---|---|---|---|
| `support_unavailable` (prepare status) | prepare/resume | gate card: retry, back; adult can attest | oversight `supports` = `unavailable_support` + gap with review path |
| readiness `recoveryActions` | prepare/support-delivery | `retry` · `use_equivalent_route` · `switch_response_method` · `adult_attest_support` · `save_and_exit` · `request_profile_review` · `contact_operator` | same, plus review request |
| `validity: access_barrier` | answer | stay on step, calm "let's get your helper working" | counted under `accessBarrier`, never a miss |
| `profile_authority_withdrawn` 409 | reconcile, tutor chat/homework/agent | saved work visible; no new adaptive work | family `view_profile`; school review |
| `profile_temporarily_unavailable` 503 | prepare (typed), reconcile, tutor chat/homework/agent | retry later (work preserved) | — |
| `render.status` failed/unavailable/cancelled | explainer | storyboard + transcript only | recap section shows status |
| `410 rendition_*` | media | drop media, keep storyboard | — |
| `service_unavailable` section | oversight | — | "couldn't load" + retry (`retry.afterSeconds`) |
| `gap_not_open` 409 | review request | — | refresh oversight |

## 8. What the frontend must do (from the pack) — backend is ready for

- Learner: declare capabilities; report delivery; render required supports from
  `renderProfile`; handle `support_unavailable` (web done, mobile TODO); access-barrier
  answers; explanation offers per §3 (never two compulsory explanations before
  practice); media with Range playback, captions, transcript, low-data choice;
  synthetic-voice label.
- Parent: §4 sections in plain language; distinct data states; correction/review
  actions wired to the listed routes; pending revision shown as pending.
- Teacher: subject view + class exceptions; permitted actions only; no ranking.
- Mobile parity for all of the above (mobile keeps its own prepare-state table).

## 9. Known backend limits you should not paper over

- Narration is English-only; Lingua explanations are never voiced by the renderer.
- Draft (pending human review) content: expanded explanation extensions and tutor
  draft supplements serve outside production by default; never label them reviewed.
- `nextChecks` are planned, not scheduled (`scheduled:false`).
- Mobile does not yet handle `support_unavailable` (no compile coupling to the
  lesson-shell enum).

## 10. Regenerating fixtures

```bash
cd services/learning-svc
DATABASE_URL=postgres://… AIVO_REQUIRE_DB_TESTS=1 AIVO_WRITE_HANDOFF_FIXTURES=1 \
  npx tsx --test --test-concurrency=1 tests/pv-supports.integration.test.ts \
  tests/pv-media.integration.test.ts tests/pv-oversight.integration.test.ts
```

(`pv-media` needs FFmpeg with libflite + librsvg — Ubuntu's `ffmpeg` package.)
