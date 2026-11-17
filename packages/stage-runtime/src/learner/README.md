# Learner presentation runtime (v1)

Import `@aivo/stage-runtime/learner`, not the package root's legacy SessionMachine.
`createLearnerStageController` holds one synchronous reducer snapshot per session;
React players subscribe through `useSyncExternalStore`. Renderers dispatch public
`StageEvent`s, never mutate cursor, verdict, mastery or completion. Server-issued
`ref.revision` is the persisted plan/projection version, not a client counter.
Snapshot `position` comes from the server's prepared `stepIndex`; it rejects
cursor echoes within one plan revision. Do not increment either in a renderer.

## Ownership and effects

The authority adapter wraps the installed `useLessonSession` transport and its
attempt/completion sync implementations. `createStageEffects` serializes writes,
requires a journal append before sending, and accepts only matching scoped
receipts. Recovery reuses the original operation ID. An acknowledgement timeout
does not mean a wrong answer or failed completion. No grading or reward logic
lives here. Existing completion/recognition UI remains outside this package.

`CommandJournal` scopes by account, tenant, learner and session. Persisted evidence
requires `ProtectedJournalStorage` (encrypted at rest plus an exclusive scope
lock); absence of permitted storage is explicitly non-durable. Offline does not
ship writes or imply work is saved. Storage failures cannot produce receipts.
Purge on account/tenant change and logout; records expire after at most 24 hours.
Never log drafts, evidence, raw audio, raw pen points or receipt bodies.

## Prompt 04: input / response modes

Use the closed `Workspace`, `WorkspaceDraft`, `AttemptEvidence` and
`SemanticOperation` registry in `@aivo/tutor-surface-protocol`. Capabilities carry
`inputKinds` and `responseModes`. Keep pointer samples and unfinished strokes
inside the renderer; dispatch semantic drafts or settled reference/digest pairs.
Bracket gestures with `INTERACTION_STARTED` / `GESTURE_SETTLED`; composition uses
the same start event and `COMPOSITION_SETTLED`. All input methods reach the same
explicit attempt command. Do not grade locally or submit from pointer movement.

Both hosts accept `extensions: LearnerStageExtensionSlots<ReactNode>`:
`workspaces[kind]` renders a workspace, `inputKinds[evidenceKind]` renders optional
input controls and `responseModes[mode]` renders negotiated alternative controls.
Each receives the same `LearnerStageRenderContext` (snapshot, draft update,
explicit submit, public dispatch). No extension owns a second draft/advance loop.
Both `LearnerStageWorkspace` implementations are inserted at the activity slot,
preserving authored stimulus/visuals alongside the projected interaction, Focus,
break, recovery and chat gates mounted around it. The v1 authority codec migrates
only choice responses: new codecs must preserve installed answer pins and
negotiate scoped receipts before enabling additional projected workspaces.

## Prompt 05: audio / coach slots

Snapshot and patch `narration` carry versioned cue IDs, text, language, approved
asset IDs and time windows. Audio and coach are optional host slots, not workspace
replacements. Use `extensions.audio` / `extensions.coach` for additive UI,
`announcementId` to dedupe outcomes and the narration's cue revision for
read-aloud. Media failure must not block input,
support, stop, break or exit. Suppress optional cues for quiet mode, screen-reader
operation, background and active narration. Capture stays consent-gated.

## Prompt 06: patch application

Use scoped `SUPPORT_REQUESTED` once per outstanding problem decision.
`SUPPORT_UNAVAILABLE` preserves work and reports policy/offline truth.
`REPRESENTATION_ACCEPTED` accepts offered work; `PRACTICE_REQUESTED` returns
from a walkthrough, restoring only compatible same-problem parked drafts.
Answer-modeling patches set `recheckRequired`; practice is not independent mastery.
Workspace replacements retain their original workspace, draft and reference.
`ORIGINAL_VIEW_RESTORED` restores them only at the patch's current binding and
with server permission (`originalViewRestorable`); evaluation and interactions
defer restoration. New authoritative revisions invalidate it. Restoration never
rewinds the revision, verdict, attempt history or answer exposure.
Patch provenance is public policy/request metadata only. Decision IDs dedupe
alongside patch IDs. Required access support queues ahead of advisory support,
but never interrupts an active interaction or submitted attempt.

Dispatch `PATCH_RECEIVED` only after server envelope/asset/policy validation.
Patches require matching session, problem, base revision and a new patch ID.
Explicitly nonstructural hint/access overlays without a workspace may retain
the base revision; they do not consume a structural proposal.
They queue during evaluation, composition and gestures. `retain` must fit the
current draft; `map` requires explicit stable-ID mappings; incompatible/`park`
patches wait for `PATCH_ACCEPTED`. Parked drafts retain their original ref and
are never silently submitted in the replacement representation. Equivalent
representations retain problem identity. No advisory patch can advance a cursor
or assert correctness/mastery. Walkthrough progression uses the current cue ID.

Unknown renderers/capabilities use only the server-approved compatible player;
never render markup or invent a fallback activity. Extending a registry requires
protocol, projection, reducer, both players and parity fixtures together.

### Prompt 06: support-delivery timing

The pilot creates an optional, scope-local `createSupportTiming` observer only
when learner-stage presentation (`learnerStageV1`) is enabled. It timestamps an
accepted support request, or an accepted retry verdict if no later support
request exists. Same-ID retries retain that start. Invalid/unavailable/duplicate
patches do not produce delivery measurements. New authoritative bindings clear
timing state; the patch cache is bounded to 32 entries.

- `received`: start → validated patch delivered to the controller, before its
  reducer runs (after transport validation, adoption and journal acknowledgement).
- `applied`: start → reducer application, including any queued interaction or
  explicit representation-acceptance delay.
- `visible`: start → the web/native coach's post-commit effect. This is a UI
  commit marker, not a physical-paint measurement.
- `announced`: application → first walkthrough cue's polite live-region commit.
  This measures announcement enqueue, **not** screen-reader speech completion.

Both hosts use the existing first-party learner-analytics queue, privacy
validator and intake; no new vendor or transport. Events are
`scaffold_patch_received`, `scaffold_patch_applied`, `scaffold_patch_visible`
and `scaffold_first_step_announced`. Their only properties are the closed support
kind and a latency bucket (`<50/100/250/500 ms`, `<1/2/5 s`, `>=5 s`). Raw
milliseconds, learner/session/problem/request/patch IDs, cues and answers never
enter these event properties. Patch IDs stay in the observer's private memory
for deduplication only. Measurements are emitted once per patch and phase.

#### Reproducible local measurement (200 fresh decisions)

From the repository root, use a **fresh disposable local Postgres database**:

```sh
source ~/.nvm/nvm.sh && nvm use 24
createdb --maintenance-db=postgresql://postgres:postgres@127.0.0.1:5432/postgres aivo_p06_g2_final
export DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:5432/aivo_p06_g2_final
pnpm --filter @aivo/db run db:migrate
node services/learning-svc/scripts/measure-scaffold-support.mjs
```

Choose another fresh database name on subsequent runs; do not point this at a
shared or production database. `P06_MEASURE_RUNS` accepts 200–1000 (default 200).
The script runs the opt-in adaptive-actions measurement case against the real
Fastify `/adapt` route, real DB locking/persistence, real lesson-shell patch
projector and real stage-runtime controller/reducer. Every iteration provisions
a fresh synthetic family/session outside the timing window, advances to the
same authored Science `cl7` item, then measures its first in-place hint request.
It asserts a fresh (not replayed) decision and a valid, applied walkthrough.
Percentiles use the nearest-rank method; no random delays or model calls.

Measured on Linux x64, shared Intel Xeon VM, 8 logical CPUs, Node v24.22.3:

| Stage | p50 (ms) | p95 (ms) |
| --- | ---: | ---: |
| Request → received | 11.005 | 22.347 |
| Request → applied | 11.045 | 22.397 |
| Request → headless visible callback | 11.053 | 22.410 |
| Applied → headless first-step announce callback | 0.009 | 0.015 |

**Machine/method caveat:** these are headless local compute figures, not device
or browser-rendering results. The last two rows invoke the production observer
callbacks immediately after checking the real first-step reducer state; there
is no React paint, native commit, screen reader, physical network, offline
journal, structural cursor-return bridge, or fraction/manipulation renderer in
this benchmark. Boot and fixture creation are excluded; every measured `/adapt`
decision is fresh. Shared-VM load and warm caches affect the numbers.

The implementation prompt pack, Prompt 06, specifies first valid support
**p95 ≤2 s under 150 ms RTT**, optional nonblocking checking at **500 ms**, and
truthful timeout/retry at **5 s**. Adding a **modeled**, not measured, 150 ms RTT
to local application p95 gives **172.397 ms**: the local compute budget is met.
The actual 150 ms-RTT rendered web/native p95 budget remains **unverified** by
this headless run; do not present these callback figures as screen-reader or
physical-device latency. Existing effects tests cover the 500 ms checking and
5 s recovery timers; they are not inferred from these short requests.
