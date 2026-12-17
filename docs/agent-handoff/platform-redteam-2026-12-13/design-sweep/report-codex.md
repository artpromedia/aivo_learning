# Public trust sweep for #611

Base `origin/claude/611-switch-on` at `7b4ba60436ad5fc0f3d15ca7627bd2efd1b822d5`. All deliveries use `codex/611-sweep-public-trust`. Each section identifies the product commit. The report commit immediately following it is the push tip sent to the owner.

Only the switched page bodies change. Metadata, published routes, switches, registry, policy files and shell remain with their existing owners. The new pages use the approved public frame and patterns. These individual routes had no separate approved sample. No PR, Actions, staging, production or live sign-in. Verification uses local data and the code in this worktree.

## Checks for each delivery

From `apps/web`, I used `pnpm exec vitest run <selectors> --minWorkers=1 --maxWorkers=2` (one worker for initial failing tests) and `pnpm exec tsc --noEmit -p .` with a 9 GB heap limit. The full selection always includes `src/components/public-site`. The four root checks in the tables refer to the following commands.

- `node scripts/ci/check-design-ratchets.mjs`
- `node scripts/check-language-surface-copy.mjs`
- `node scripts/i18n-audit.mjs`
- `node scripts/ci/check-official-logo.mjs`

## Prompt 1 · Trust pages and legal directory

Product commits `ef7185c79726d5e4b499cbd0308f240ecaefb05a` and `6bd1d7c960df17defd6b05013c3e3d8b96e4e6d5`.

- Began with `/trust/ai-governance`. Its new body and `/trust/subprocessors` render the full governed model disclosure, with the same title fallback as the overview when the claim is unavailable. The provider table preserves all five sets of details.
- `/trust/privacy-child-data` keeps the privacy action. `/legal` lists published records with dates, statement links and cookie controls. `/trust` keeps the published overview and uses the new contact-only notice for a publication hold.
- The five route files select `TrustPages.tsx` and `TrustPages.module.css` only on the public switch. `TrustPages.test.tsx` checks both choices, English content direction, Arabic page direction, locale links, all original fragment targets, publication holds and missing claims.
- The existing overview already owns the pilot destination and research and reliability fragments. No new claim or hard-coded copy of the model disclosure was added. The Gate 3 bodies and their disclosure test remain intact.

| Local run | Passed | Failed |
| --- | ---: | ---: |
| TrustPages against original bodies | 7 | 19 |
| TrustPages PublicPages.disclosure Trust.test PublicSite.test | 63 | 0 |
| Same selectors plus full public-site directory | 150 | 0 |
| ESLint on seven TypeScript files | 7 | 0 |
| TrustPages with new phone row labels check before CSS change | 26 | 1 |
| Same full selection after phone and font changes | 151 | 0 |
| ESLint on two revised TypeScript files | 2 | 0 |
| Design check before generating brand files | 0 | 1 |
| Design, copy, i18n and logo with generated assets present | 4 | 0 |

Two initial web typechecks, one started before the edits and one after, each reported four learner-support errors. The offline worktree had older library declarations. The brand check also saw 269 literals instead of 476 because the offline install had not generated the brand files. Built the four changed workspace packages (aivo-intelligence-contracts, api-client, pedagogy and lesson-shell) and brand with their own build scripts. The web typecheck passed with zero errors after that rebuild. The design ledger then matched with 1,045 focus utilities and 4,421 raw colours. No ledger edit. Copy had 0 failures, i18n 0 findings. The logo check passed with the existing open entries. The public-site suite logged React list-key warnings in the existing PublicSite test.

Offline visual check with the real shell, local fonts, CSS modules and Tailwind, mocked Next routing/images and synthetic draft state. Covered en, es and ar at 390, 834, 1112 and 1440 px. Scratch `capture.sh 1 first` failed 15/15 fixture imports due to a route glob. Explicit imports passed 15/15 in `capture.sh 1 v1`. `measure.sh 1 v1` rendered 60/60 layouts. It exposed 3 phone tables needing horizontal scrolling and 20 Arabic layouts inheriting the wrong English heading font. After the fixes, `run.sh 1 v2` and `python3 details.py v2` passed 15/15 fixtures, 60/60 layouts, 252/252 headings, 96/96 dates and 240/240 body controls for 44 px targets and blue focus. All 1,440 measured shell controls met 44 px. The five provider rows retain all 15 value labels on phones. No overflow. These are static captures without live hydration.

**For the lead** · Translations for TrustPages remain open. English-only passages use explicit English language and left-to-right direction. I did not translate legal text or change publication state. Please review the new bodies against the trust sample.
