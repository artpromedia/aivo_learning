# Comprehension & language — frontend consumer contract (proposed)

Status: **proposal from the frontend (Devin, Prompt 2)**. The backend
(Claude Code, Prompt 1) owns the canonical contract. Where its names differ,
the backend wins and only the parsers in
`apps/web/src/lib/comprehension-language/` change (web and mobile share them via
the `@/` alias).

Contract version: `comprehension-language/v1` (`CL_CONTRACT_VERSION`). A payload
with any other version, a missing task identity, or an invalid shape renders the
honest **content unavailable** state; nothing is guessed.

## Transport

No new routes. Everything rides the existing lesson-shell wire:

- Task: `step.domainTask = { schema, construct, scored, payload, itemRef? }`.
- Response: `POST …/answer` with `domainResponse: { schema, value }`, where
  `value` always carries `{ contractVersion, task: { taskId, itemVersion, planRevision }, … }`.
- Verdict: `AnswerResponse` plus a new optional `componentResults` (below).
  Without it the UI shows "saved, not marked" and never a client verdict.

## Schemas

| schema | surface | payload (learner-safe only) | response `value` |
|---|---|---|---|
| `NOVA-WP@v1` | staged word-problem workspace | `problem { text, anchors[{id,text}], language }`, `stages[{id: understand\|show\|solve\|check, status}]`, `representation {kinds, maxParts}?`, `strategies[{id,label}]`, `unitOptions[]`, `allowNotEnoughInfo`, `savedWork?` | `{ stage, work: { [stage]: … } }` (one stage per send) |
| `SENT-BUILD@v1` | sentence composer | `demand: reconstruct\|combine\|frame\|create`, `model` (**only** for `reconstruct`; refused otherwise), `clauses[]`, `frame[{id,role,label}]`, `bank[{tokenId,text}]`, `allowTyping`, `prompt`, `stimulus {text?, imageAlt?}`, `language`, `savedWork?` | `{ method: chips\|typed, tokens[{instanceId, tokenId, text}], text }` |
| `TENSE-TIME@v1` | tense/time practice | `demand: recognize\|produce`, `scenario`, `timeCue {text,label}`, `timeline {points[], markerId}?`, `choices[]` (recognition only), `stem?`, `responseModes[]`, `bank[]`, `language`, `savedWork?` | `{ mode, choiceId, composer }` |

Server-only (never in the payload): anchor classification (question /
relevant / distractor), accepted answers, solution graphs, rubric keys,
target verbs for production items.

Rules the client enforces when parsing:

- `model` on any demand other than `reconstruct` → payload refused (T07).
- `recognize` is select-only; `produce` never shows `choices` (T10–T12).
- Repeated words are separate token **instances**; the bank token can be placed
  any number of times (T08). The free AAC board (`ECHO-COMM@v1`) is untouched.

## Task supports (any schema)

`payload.taskSupport = { supports[{ kind, countsAs }], languageRole: access|target, framing? }`

- `kind`: `what_is_it_asking | read_aloud | repeat | vocabulary | visual_model`.
- `countsAs`: `access | strategy | linguistic_cue | partial_model | complete_model`.
- `read_aloud`/`repeat` use the lesson TTS and are access (independence unchanged).
- Content supports are **not offered** until the backend exposes a
  server-recorded request. Proposed: a lesson event
  `task_support_requested { stepId, taskId, kind }` → `{ text }`, recorded with
  its `countsAs` before the content is returned (T18). The UI hook point is
  `DomainTaskCtx.requestSupport`.

## Receipt: `AnswerResponse.componentResults` (proposed)

```ts
{
  task: { taskId, itemVersion, planRevision },
  dimensions: Array<{
    dimension: string;            // comprehension, relationship, calculation, meaning, word_order, tense_meaning, …
    status: "demonstrated" | "not_yet" | "uncertain" | "unscored" | "needs_review";
    evidence: "recognition" | "reconstruction" | "combining" | "cued" | "independent" | "transfer" | "unscored";
    message?: string;             // learner-safe, server-authored
    reason?: string;              // scorer_unavailable, ambiguous_input, …
  }>;
  revisionFocus?: { note: string; suggestion?: string };   // one improvement; the learner applies it
  stages?: Array<{ id, status }>;                           // word problems: the server advances stages
}
```

- A receipt whose `task.planRevision`/`taskId` differs from the rendered task, or
  `reasonCode` in `plan_version_conflict | stale_plan | stale_step | step_superseded`,
  or HTTP 409 → **stale plan** (work kept, reload offered).
- `null` from the hook (sent, nothing landed) → **pending sync**, no verdict.
- `reasonCode: scorer_unavailable | needs_review` → honest saved states.

## Drafts / resume

Server `savedWork` is the cross-device truth and always wins. The client keeps
a draft keyed by `taskId:itemVersion:planRevision` (web `sessionStorage`,
mobile in-memory) and drops drafts of older revisions.

## Adult summary

`SessionAdaptiveSummary.componentEvidence?: Array<{ taskId, subjectTarget, component, demand, assistance[], responseMethod, status, uncertainty }>`
rendered by `ComponentEvidence` (web). Absent → nothing renders.

## Backend gaps the frontend is waiting on

1. Publish/freeze the payload + receipt names above (or the backend's own).
2. Author reviewed `NOVA-WP` / `SENT-BUILD` / `TENSE-TIME` items and scorers;
   until then those schemas only appear in tests.
3. `task_support_requested` (or equivalent) for content supports.
4. `componentResults` on the answer response and `componentEvidence` on the
   session summary, both from persisted receipts.
5. Content: `writing-k-ind-03` supplies the exact sentence but is labelled
   `independent_practice`; it is reconstruction evidence.
