# Learner presentation runtime (v1)

Prompt 07 recognition is exported from `@aivo/stage-runtime/learner/recognition`
and this learner entry. Its canonical `CompletionReceipt` is distinct from the
protocol's `StageCompletionReceipt` presentation contract. Completion still uses
the installed authority and its `completionResult`; `scopedCompletionReceipts`
stays false until completion commands are journal-owned and reconciled end to end.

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

Implemented by `audio.ts` / `speech.ts` over the `MediaPort` in `ports.ts`.
`createStageAudio` owns one playback generation (`playbackId`) per stage; replay,
problem switch, sign-out or another claimed scope (`claimAudioScope`) stops the
previous one and its callbacks are ignored. 500 ms without `AUDIO_STARTED` shows
waiting; 1500 ms cancels the generation and keeps Replay. Engine boundaries map to
grapheme-safe spans; without them the whole segment is emphasised between confirmed
start/end. `restricted` guidance (the `readAloudPermitted` guard) never reaches a port.
`createStageCapture` records only from an explicit Record, caps at 20 s, accepts one
`speech-attempt-receipt@v1` scoped to the stage/capture/attempt key, and returns
`voice-ref` evidence once for the explicit Submit. Dictation yields only text.

## Prompt 06: patch application

Dispatch `PATCH_RECEIVED` only after server envelope/asset/policy validation.
Patches require matching session, problem, base revision and a new patch ID.
They queue during evaluation, composition and gestures. `retain` must fit the
current draft; `map` requires explicit stable-ID mappings; incompatible/`park`
patches wait for `PATCH_ACCEPTED`. Parked drafts retain their original ref and
are never silently submitted in the replacement representation. Equivalent
representations retain problem identity. No advisory patch can advance a cursor
or assert correctness/mastery. Walkthrough progression uses the current cue ID.

Unknown renderers/capabilities use only the server-approved compatible player;
never render markup or invent a fallback activity. Extending a registry requires
protocol, projection, reducer, both players and parity fixtures together.
