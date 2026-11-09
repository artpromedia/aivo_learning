# Scratch Pad Mobile & Offline Plan

## Mobile canvas

`apps/mobile/src/components/ScratchPadCanvasNative.tsx` — react-native-svg
drawing over the responder system, sharing the **exact** reducer, autosave
builder, and idempotency semantics with web via `@aivo/scratch-pad` (babel
alias → package source). Touch + stylus (Apple Pencil / S Pen report as
touches with `force`, captured as pressure). Tools are `ScanTarget`s in the
platform SwitchScan system; a typed alternative is always present; clear
requires confirmation. The learner surfaces screen
(`apps/mobile/src/screens/LearnerSurfaces.tsx`) mounts the durable
session flow (create → draw → autosave → submit); parents/teachers review
via `apps/mobile/src/screens/LearnerWork.tsx` (route parity:
`learners/[learnerId]/work`, `students/[learnerId]/work`).

## Offline model

The safety property is server-side: the autosave ledger is unique on
`(session, page, seq)`, so **any** replay is a no-op. Clients therefore
never need to know whether a save landed — they retry the same seq until
acknowledged.

- **Web/PWA:** `apps/web/src/lib/offline/offlineOutbox.ts` gains
  `scratchpad.autosave` and `scratchpad.submit` kinds
  (`queueScratchPadAutosave` / `queueScratchPadSubmit`) — durable, FIFO,
  idempotent per the outbox contract, flushed on reconnect.
- **Native:** the canvas holds the pending payload in memory and retries on
  the 4s cadence (same-seq). SecureStore's ~2KB value cap makes it unsuitable
  for stroke payloads, so cross-restart durability comes from the server:
  sessions resume by re-fetching `GET /sessions/:id` (draft strokes
  included) — backgrounding or restarting the app never loses acknowledged
  work, and unacknowledged work is bounded by one autosave interval.
- **Sync status** is surfaced in the UI (`autosave.saved` /
  `autosave.retrying` live regions) on both platforms.
- **Conflict resolution:** last-writer-wins per seq is impossible to corrupt
  because seqs are per-client-session monotonic and the merge
  (`applyAutosavePayload`) is deterministic and replay-safe (verified by
  unit + e2e replay tests).

## Performance & battery

- Points are thinned on autosave (`simplifyPoints`, ≥1.5 canvas-unit
  spacing) — rendering keeps full resolution, the wire/storage path doesn't.
- Payload caps (500 strokes / 4000 points / 512KB) keep saves small;
  artifacts are capped at 4MB.
- The 4s autosave cadence batches strokes instead of per-stroke network
  chatter; the per-session rate limit (60/min) bounds worst-case flooding.
- Undo history is op-based (max 100 ops), not bitmap snapshots — memory
  stays flat with hundreds of strokes.
- Draft storage cannot grow unboundedly: pages hold the merged snapshot
  (not the ledger), and the ledger lives server-side.
