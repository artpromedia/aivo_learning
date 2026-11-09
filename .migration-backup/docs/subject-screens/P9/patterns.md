# P9 Gate A: coverage gate plan, registry shape and audit method

P9 adds no new learner pattern. Gate A for P9 is the certification plan: how the
registry is shaped, what the gate enforces, and how each pattern is audited.

## Registry shape

`packages/content-pack/src/pattern-coverage.ts` exports `PATTERN_COVERAGE`. This is the
union of the P1a/P1b base, P2 and P3 math, P4 and P5 science, P6 literacy and speech,
P7 and P8 whole-learner registries, plus the domain-task rows. Each entry has these fields:

| field | meaning |
| --- | --- |
| `id` | Stable pattern id (`P-…`, `P2-…`, `P3-…`) referenced by `coverage-matrix.csv` |
| `name`, `subjects`, `subDomains` | Taxonomy placement |
| `bands` | Age bands claimed (`prek2`, `g35`, `g68`, `g912`) |
| `status` | `kit`, `band-activity`, `domain-task`, `implemented` or `planned` |
| `web`, `native` | Renderer paths (must exist) |
| `answerRule` | Deterministic engine rule; the server is the scoring authority |
| `tests` | Answer and accessibility test paths |
| `exemplars` | Skill-graph codes of exemplar scenes |
| `owningSession` | Session that owns the pattern |

`docs/subject-screens/P9/coverage-exceptions.json` holds dated exceptions:
`rows[]` for taxonomy rows and `patterns[]` for per-pattern/per-band gaps. Each
exception has a `reason`, `decidedBy`, `date` and `reviewBy`. An expired or
malformed exception fails the gate.

## Gate (`pnpm subject:coverage` → `scripts/check-subject-screen-coverage.mjs`)

| rule | fails when |
| --- | --- |
| R1 taxonomy | A CSV subject × sub-domain × band row has no registered, non-planned pattern serving that band and no dated row exception |
| R2 native | A non-planned pattern has no existing native renderer and no dated row in `docs/mobile-parity-design/03-exception-matrix.md` |
| R3 web | A non-planned pattern has no existing web renderer |
| R4 exemplar | A claimed band has no exported scene whose skill is in `exemplars` at that band (domain tasks: a domain fixture for the schema; band-blind) and no dated exception |
| R5 answer test | No listed test calls an engine scoring entry point with a correct/incorrect assertion |
| R6 a11y test | No listed test makes accessibility assertions. When `P9/a11y/axe-results.json` exists, the pattern must also have 0 axe violations at 375 and 1440 |

The gate runs under plain Node 24 against content-pack source, with no build and no new
dependency. Negative self-tests are in `scripts/__tests__/check-subject-screen-coverage.test.mjs`.
CI wiring (`.github/workflows/ci.yml`) is outside P9 ownership, so it is delivered as a proposed diff.

## Audit method

1. Automated axe (wcag2a/aa, wcag21a/aa, wcag22aa) on every gallery card and state at 375 and
   1440, in every register, with low stimulation, Arabic (RTL) and Japanese (CJK), on a production build.
2. Automated keyboard, switch-scan, 200% text and reduced-motion checks
   (`P9/harness/certify-web.mjs`).
3. Screenshots of every card in every register at 375, 834, 1440, small phone and tablet, with low stimulation and RTL;
   native renderers at small phone and tablet; contact sheets per group.
4. Screen-reader passes (VoiceOver, TalkBack, NVDA) need real devices or OS tooling that the
   certification VM does not have. They are listed as owner-run steps in the P9 report. The automated
   accessible-name and role checks are the proxy evidence.
5. Run the Gate B command list and classify every failure against a clean base worktree.
