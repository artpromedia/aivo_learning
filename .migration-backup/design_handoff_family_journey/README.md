# Family adaptive-learning journey — design package

Canvases (`.dc.html`) for the journey hub and Stations 1–3, plus the
engineering handoff in `handoff/`. Serve the folder
(`python3 -m http.server`) and open any `.dc.html`; each file is a pannable
canvas of artboards at real device widths, state strips and numbered
annotation pins.

| File | Contents |
|---|---|
| `00 Journey Hub.dc.html` | journey map, status grammar, role identity, station index |
| `01 Family Setup.dc.html` | Station 1 (A+B) — setup home + add learner, 3 breakpoints + 10 states |
| `02 Assessment and Care Team.dc.html` | Station 2 (C+D+E) — assessment runtime, contributor cards, the 15 invite states, invited-contributor landings |
| `03 Records Import.dc.html` | Station 3 (F) — records entry, the 12-state upload pipeline, claim review, finalize receipt |
| `09 Code Alignment.dc.html` | design → token → API mapping |
| `handoff/01-TOKEN-MAP.md` | every design literal → `tokens.json` path → CSS var → Tailwind class |
| `handoff/02-COMPONENT-INVENTORY.md` | the 33 components, their variants and states |
| `handoff/03-API-MAPPING.md` | component → endpoint/field/event |
| `handoff/04-ACCEPTANCE.md` | per-station acceptance criteria + WCAG 2.2 AA checklist |

## What has been built from it

**`docs/design-implementation/family-journey-design-system.md`** — the
implementation record: the token group, the shared grammar library, the
component barrel, Station 1A, and the two deliberate divergences from the
artboards (the learner role chip and the expired-chip border, both resolved in
favour of `01-TOKEN-MAP.md`). It also records the rows the artboards draw that
the canonical projection has no source for, and which are therefore NOT
rendered.

**`docs/reports/family-journey-design-system-report.md`** — the gap→change
matrix, the tests, the commands that ran and the open risks.

Stations 4–7 are marked "Queued" in the hub's station index and ship no
canvases yet; they compose from the same foundation when they land.
