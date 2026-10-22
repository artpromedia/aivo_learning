# Comprehension & language — frontend consumer of `task-support@v1`

The web and mobile learner surfaces consume Claude's backend contract
(`docs/learning-experience/task-support-handoff.md`, fixtures and captured
envelopes in `docs/learning-experience/task-support/`). The provisional
`comprehension-language/v1` names (`SENT-BUILD@v1`, `TENSE-TIME@v1`,
`componentResults`, `componentEvidence`) are gone; every schema, payload,
response and receipt type is imported from `@aivo/lesson-shell`.

## Where it lives

| Concern | Web | Mobile |
| --- | --- | --- |
| Payload parsing, binding, prompt anchors | `apps/web/src/lib/comprehension-language/contract.ts` (shared) | same module via `@/` |
| Chip composer (server token instance ids) | `lib/comprehension-language/composer.ts` | same |
| Receipt → learner state | `lib/comprehension-language/receipt.ts` | same |
| Drafts (server-first, local copy offline) | `lib/comprehension-language/drafts.ts` | same (memory store) |
| Word-problem work helpers | `lib/comprehension-language/wordProblem.ts` | same |
| Transport (`task-support`, `task-draft`, `taskBinding`) | `lib/api/lesson-shell.ts`, `lib/lesson-shell/useLessonSession.ts` | shared hook |
| Surfaces | `components/learner/lesson-shell/domain/comprehension.tsx` | `apps/mobile/src/components/lessonShellComprehension.tsx` |
| Adult evidence | `components/adaptive/SessionPanels.tsx` → `TaskSupportEvidence` | — (web only) |

## Rules the client follows (handoff §16)

- `NOVA-WP@v1`, `LANG-SENT@v1`, `LANG-TENSE@v1` render their own surface;
  StepActivity ("Got it") is not rendered for them on web or mobile.
- Every answer carries `taskBinding` = `step.domainTask.itemRef` + the
  session `planVersion`. With no `planVersion` no binding is invented.
  `409 stale_task_binding` re-reads the session; the learner's work is kept
  and the next send is rebuilt with the new binding — the stale body is never
  replayed.
- Supports: only the item's declared `supports`, labelled with the server's
  `label`, each requested through `POST …/task-support`; the content shown is
  the server's `support.content`. The client never classifies a support.
  Read-aloud / repeat are access: spoken even if the route is unavailable, and
  never offered (including the shell's generic read-aloud, auto-read and
  "say it again") when `payload.readAloud` is `"not_permitted"`.
- Drafts: debounced `PUT …/task-draft` with `baseRevision`; a server draft
  from `GET …/:sessionId` (`taskSupport.drafts`) wins over the local copy;
  `draft_conflict` / `stale_cursor` never overwrite newer server work.
- Results come only from `taskEvidence`. `needs_clarification`,
  `scorer_unavailable`, `presentation_not_approved`, `needs_review` and
  `not_scored` are shown as saved-not-marked states. Offline (`null`) is
  "saved on this device", never a verdict. A receipt for another item version
  is treated as stale.
- `payload.model` is shown only when the payload has one. The prompt text is
  never rewritten; `step.taskUnderstanding` anchors are highlighted in place.
- Adults read `GET /api/learning/task-support/learners/:id/evidence`: one row
  per assessed dimension with the demand phrased as "chose the form",
  "rebuilt a model", "built with a frame", "made their own sentence or answer",
  "used it somewhere new"; access support never reads as lower independence;
  `countsTowardMastery: false`, clarifications and uncertainty stay visible;
  any `itemReviewStatus` other than `approved` reads "Not approved curriculum".

## Known gaps (frontend side)

- `supportRecommendations` from the adult route are not rendered yet.
- The plain-language presentation is only shown as served support content;
  answers always send `presentationId: "original"`.
- Mobile drafts survive a remount in memory only; cross-device resume relies on
  the server draft.
- No browser, device or screen-reader run has been done. Claude's 21 items are
  `in_review` with no named reviewer; nothing here claims a learning benefit.
