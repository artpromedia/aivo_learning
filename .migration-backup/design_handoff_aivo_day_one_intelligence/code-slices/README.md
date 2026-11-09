# Code slices — production-ready mirrors

Direct writes to artpromedia/AIVO-LEARNING-ENTERPRISE-READY aren't possible from this environment, so slices ship as **patch-ready repo mirrors** under \`<slice-id>/files/\` (per the v3 brief's fallback mode). Apply by copying files to their TARGET-PATHS (restore \`(app)\`/\`[checkId]\` folder names from \`-app-\`/\`-checkId-\`), then run TEST-COMMANDS.

## Status (honest classification per the brief)
| Slice | Status |
|---|---|
| 00-FOUNDATIONS | **CODED, NOT VERIFIED** — complete files; repo typecheck/tests not yet run |
| LEARNER-TODAY-01 | **CODED, NOT VERIFIED** — e2e verifies fixture + unavailable paths once run |
| LEARNER-WHYTHIS-02 | **CODED, NOT VERIFIED** |
| LEARNER-RETENTION-03 | **CODED, NOT VERIFIED** (VERIFIED-AGAINST-MOCK once the stubbed e2e passes) |
| All remaining slices (design-slices.json) | **DESIGNED ONLY** — interactive prototype is the approved reference; code them via 26-IMPLEMENTATION-SESSIONS order |

Nothing here is claimed production-ready: backing plan/retention endpoints are BLOCKED-BY-BACKEND (28-CLAUDE-CODE-BACKEND-DEPENDENCIES items 1–2); the frontend renders typed unavailable states until they land.

## Conventions honored
Strict TS, no any, server/client boundaries (thin server pages, client feature modules), next-intl keys only (no embedded user-facing English), Tailwind brand palette (violet-600 = AIVO purple #7C3AED) — no raw hex except tutor colors delivered by data, 44px+ targets, focus-visible rings, reduced-motion guards, honest unavailable/queued/conflict states, receipts on every mutation.
