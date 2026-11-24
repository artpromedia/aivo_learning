# C12 signed-in learner release matrix: rounds

One directory per round, named by date. Each holds the candidate manifest the round was verified against, the live receipts, the signed server-evidence export, and the importer's report. The dated record beside this directory says what was run and what the release recommendation is.

| Round | Candidate | Executed | Passed | Record |
| --- | --- | ---: | ---: | --- |
| [2026-11-24](2026-11-24/) | None existed | 0 of 672 | 0 | [Execution record](../2026-11-24-c12-signed-in-learner-matrix-execution-record.md) |

What may be committed here: receipts, manifests, exports and reports. They hold identifiers, versions, modes and counts. They hold no learner work and no raw tenant or learner ID. Screenshots, videos and traces do not belong here; link them from each receipt's `evidenceLink`.

The 2026-11-24 round has a placeholder manifest (`candidate.no-candidate.synthetic.json`), an empty `receipts/` directory and no export, because there was no candidate to export from. Its report shows 672 journeys, all untested.

How receipts, the manifest and the export are checked: [`docs/curriculum/k12-7/journey-evidence.md`](../../curriculum/k12-7/journey-evidence.md).
