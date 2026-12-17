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

## Prompt 2 · Pilot evidence, security and accessibility

Product commit `dad6123372c65e98250c1e0b49e5260f591bd45c`.

- `/trust/evidence`, `/trust/security` and `/trust/accessibility` use `TrustStatement.tsx` and its CSS. These preserve structured data, status chips, assurance reads, local explanations and the existing statement fragments. Security continues to call `GovernedClaim`. Its English passages set their own language and direction.
- `LegalDocumentPage.tsx` and its CSS under `public-site` provide the public appearance. The adapter delegates the default to the original component. This keeps edits within the assigned files. It uses the same publication and draft checks and the shared markdown parser. It strips only presentation classes from parsed content.
- Before switching the pilot I checked its source, four observed pairs, four checkpoints and all four required caveats. The approved `PilotSummary` supplies them from the registry. Neither evidence-only presentation shows simulated examples. The governed version shows the exact English text in each locale and the checkpoint table replaces the earlier chart toggle. The preceding version localized its caveats.
- Arabic, Chinese, Hindi and Portuguese catalogues use translated values for the capability identifier. These selected nonexistent message keys. The switched view maps those four values to the existing capability chip without changing the text, data files or the separate unmeasured status. The original path is unchanged.

| Local run | Passed | Failed |
| --- | ---: | ---: |
| LegalDocumentPage against the old component | 0 | 8 |
| LegalDocumentPage with public appearance | 8 | 0 |
| TrustStatement against the original routes | 0 | 9 |
| TrustStatement with all ten badge checks before implementation | 6 | 13 |
| TrustStatement and evidence-honesty | 40 | 0 |
| TrustStatement, LegalDocumentPage, evidence-honesty and public-site | 189 | 0 |
| TrustStatement after correcting fixture key warnings | 19 | 0 |
| TrustStatement with the English claim language checks before fixing the two translated views | 17 | 2 |
| Same full selection after language and breadcrumb fixes | 189 | 0 |
| ESLint on seven changed TypeScript files, twice | 7 per run | 0 |
| Design, copy, i18n and logo, twice | 4 per run | 0 |

The first typecheck reported two type errors in a test-only async rendering helper. I replaced that helper with React’s server stream renderer. The final typecheck passed with zero errors.

Same four widths and three languages offline. Scratch `capture.sh 2 p2v1` and `measure.sh 2 p2v1` passed 9/9 fixtures and rendered 36/36 layouts. Twenty Spanish breadcrumb targets measured under 44 px. Nine 390 px axe scans found no violations but left the Arabic evidence contrast check incomplete. After the fixes, `run.sh 2 p2v2` and `summary-expanded.py p2v2` passed 9/9 fixtures and 36/36 layouts. All 624 standalone body targets and 864 shell targets met 44 px. The 84 smaller links occur in running text. All 708 body focus outlines were blue. All 156 in-page links resolved. All 12 evidence views exposed the source and full caveats. Nine main-content axe scans at 390 px returned 138 rule passes, no violations and no incomplete rules. The two scratch capture runs each logged 246 key warnings from resolving the async tree. The final statement unit test uses the native stream renderer.

**For the lead** · Please review the change to the governed pilot presentation and track the four source catalogue identifiers. I kept the registry, English-only policy copy and original status model intact. The tests use the actual published markdown and synthetic withheld cases.

## Prompt 3 · Legal documents

Product commit `4f5a095325eaa1e72a96659f8a6384d583229ec7`.

- The route files for `/privacy`, `/terms`, `/cookie`, `/coppa`, `/ferpa`, `/delete-account`, `/accessibility` and `/security` select `LegalDocument.tsx` under the public switch. The two public legal CSS modules and the public `LegalDocumentPage.tsx` adapter provide the cards, scrollable table regions and print layout. The privacy intro and six questions stay behind the publication guard.
- `LegalDocument.test.tsx` compares off-state HTML, article text, heading order, fragment snapshots, links, claim IDs, effective dates and change records in en and ar. It also checks a publication hold on every page. The policy files, publication rules and shared parser are unchanged.

| Local run | Passed | Failed |
| --- | ---: | ---: |
| LegalDocument against original routes | 19 | 21 |
| LegalDocument with the reader | 40 | 0 |
| LegalDocument, LegalDocumentPage, legal-publication-guard, legal-publication-metadata and public-site, before and after CSS fixes | 263 per run | 0 |
| ESLint on the eleven changed TypeScript files | 11 | 0 |
| Next PostCSS pure module compilation for five Trust and Legal stylesheets | 5 | 0 |
| Web typecheck, twice | 1 per run | 0 |
| Design, copy, i18n and logo, twice | 4 per run | 0 |

Design counts were unchanged. Copy had zero failures and i18n zero findings. The existing logo exceptions remain open.

Same offline fixture setup, four widths and three languages. The first `capture.sh 3 p3v1` and `measure.sh 3 p3v1` passed 24/24 fixtures, 96/96 renders, 1,728/1,728 fragments and 3,828/3,828 focus checks. There were 165 table measurements with forced word breaks out of 264. Print included shell controls in 24/24 views and hid the privacy answers. The eight English PDFs had 91 pages.

After the CSS fixes, `run.sh 3 p3v2`, `summary-legal.py` and `legal-final.py` repeated those counts with zero split words, zero page overflow and all 93 overflowing tables in named keyboard-scrollable regions. All 3,036 standalone and 2,304 shell controls met 44 px. The 645 smaller targets were inline prose links. All 24 print views hid shell controls and kept the document header. All 18 localized privacy question and answer pairs matched. `arabic-print.cjs`, `inspect-print.py` and `audit-pdf.py` checked the eight English A4 files (70 pages) and Arabic Terms (18 pages). No blank pages or clipped text. Arabic Terms measured one extra pixel of scroll width in 720 px print emulation with no element overhang or PDF clipping.

**For the lead** · The shared markdown parser displays the leading hash in the privacy annexes heading. I preserved it under the policy and anchor lock. Please review it separately. I did not modify publication records, translate policies or check a physical printer.

## Prompt 6 · Family entry and campaign

Product commit `eb25f18d0b965dbc4cc1849eae7df1f30ab6a313`.

- The route files for `/families/get-started`, `/families/recover` and `/families/welcome-back` select `FamilyEntry.tsx`. They reuse the approved family styles and add `FamilyEntry.module.css`. Recovery keeps only sign-in and status. Returning families get sign-in and a recovery link. Neither route reads an offer.
- `FamilyEntryJourney.tsx` lays out the same six catalogue steps, served display prices, free chip, unavailable state, synthetic profile and handoff. The original journey and CTA components embed the earlier focus utilities. I left those modules intact and used a separate public template with the same catalogue, pricing adapter, profile example and structured data. `FamilyEntry.test.tsx` compares all four bodies to their originals with real en, es and ar translations, including text, headings, JSON-LD, data attributes and ordered links.
- `/start` selects `FamilyEntryCampaign.tsx` inside the page. The two body buttons use one value in `FamilyEntryCampaign.module.css`, `--campaign-action: var(--access-ink)`. The synthetic art, noindex setting, catalogue checks, separate school destination and Free plan parameter remain. I extended the existing campaign test with real locale fixtures, both choices, price and degraded cases and click events. No existing assertions were removed or relaxed.
- `FamilyEntrySignup.tsx` uses the existing campaign query allowlist after hydration and the consent-aware analytics function with the original three placements. It accepts the server's signup URL for get-started. `FamilyEntrySignup.test.tsx` checks those handoffs and that the click still navigates. The server URL test reproduced a difference when the client build host differed from the server.

| Local run | Passed | Failed |
| --- | ---: | ---: |
| FamilyEntry against the four original routes | 12 | 12 |
| start-page against original campaign, twice as the comparison was expanded | 10 per run | 7 per run |
| FamilyEntrySignup before creating the component | 0 | 1 import failure |
| FamilyEntrySignup using original CTA styles | 0 | 3 |
| FamilyEntrySignup with the ink link | 3 | 0 |
| FamilyEntry and get-started-page | 61 | 0 |
| start-page and CampaignCta, off and on | 21 per run | 0 |
| get-started-page and start-page, on | 54 | 0 |
| FamilyEntry, start-page, get-started-page, CampaignCta, event-schema and public-site | 354 | 0 |
| FamilyEntrySignup including the server URL case before correction | 3 | 1 |
| get-started-page, start-page and FamilyEntrySignup after correction, on | 58 | 0 |
| Same full selection after correction | 355 | 0 |
| ESLint on three campaign files twice, eight family files and all eleven together | 3, 3, 8, 11 | 0 |
| Next PostCSS pure module compilation on seven Trust, Legal and FamilyEntry stylesheets | 7 | 0 |
| Web typecheck, twice | 1 per run | 0 |
| Design, copy, i18n and logo, twice | 4 per run | 0 |

On runs used `set -a`, sourced `scripts/ci/switch-on/switches-on.env`, then `set +a`. The design ledger held at 1,045 focus utilities and 4,421 raw colours. Copy had zero failures, i18n zero findings, and the logo exceptions remain with the lead.

Before the server URL adjustment, `capture.sh 6 p6v1`, `measure.sh 6 p6v1` and `summary-family.py p6v1` passed 18/18 offline fixtures and 72/72 layouts in en, es and ar at the same four widths. These used unusual synthetic prices and unavailable plans. All 84 currency occurrences fit on one line, including the Arabic views, and no price appeared in an unavailable view. All 288 body and 1,266 shell targets met 44 px. All body focus outlines were blue, all 144 filled body actions were ink, and all 24 campaign hero images loaded locally. At 390 px, 18 main and six campaign masthead axe scans gave 214 rule passes with zero violations or incomplete rules. No live campaign or analytics requests.

**For the lead** · The existing top-bar campaign link in the shared PublicSite still includes the legacy utility class through CampaignCta. All 24 rendered campaign header links had an ink background, blue 3 px focus and the Free parameter. I left the shared header alone. If the owner changes Q2, review the header alongside the body constant. Please keep the public journey and original template in sync if the step slots change. No physical devices or full Next server were exercised in the sweep.

During testing the lead branch moved to `f2092ae5`. Its changes since the sweep base shared no file paths with this branch. All results use the base at checkout. The lead handles integration.
