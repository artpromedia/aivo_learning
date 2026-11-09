# Learning experience frontend status

The backend-owned contract in [frontend-handoff.md](./frontend-handoff.md) is authoritative.
See Claude's [delta ledger](./delta-ledger.md) and [integration record](./integration-record.md)
for implementation evidence and integration details, including the E2 route table in §3.1.

| Experience | Web | Native |
|---|---|---|
| E1 — Co-learning | Wired to the real routes; not device-verified. | Wired to the real routes; not device-verified. |
| E2 — Projects and portfolio | Wired to the real routes; not device-verified. | Wired to the real routes; not device-verified. |
| E3 — Classroom | Wired to the real routes; not device-verified. | Wired to the real routes; not device-verified. |
| E4 — Offline packages | Catalog-driven limited state; parity is not claimed. | Ready is unreachable until the B2 lifecycle and a manifest signature verifier exist. |
| E5 — Learner voice | Wired to the real routes; not device-verified. | Wired to the real routes; not device-verified. |

## Remaining evidence and capability gaps

- Native offline playback is unavailable.
- Screen-reader and device evidence has not been collected.

## task-support@v1 (comprehension, word problems, sentence building, tense)

Backend contract handoff: [task-support-handoff.md](./task-support-handoff.md).
Generated coverage matrix: [task-support/coverage-matrix.md](./task-support/coverage-matrix.md).
Fixtures from real contracts in `task-support/fixtures/`, and route envelopes
captured from the real routes in `task-support/envelopes/`. The frontend has
not been built yet (Prompt 2). Every capability is `practice_only` until
reviewed content is approved.
