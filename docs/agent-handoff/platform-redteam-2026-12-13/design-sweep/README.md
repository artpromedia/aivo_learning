# Design sweep, 2026-12-17: off-brand public pages and learner glitches

The owner asked for this after seeing production with the switches on:
- `/trust/ai-governance` is off the chosen brand direction;
- `/learner/projects` shows key paths such as `learningExperience.projects.responseModes.writing`;
- the learner home shows plan and adult state;
- `/learner/stages` is the 14-tutor roster, although learning is now organised by subject (D12).

The sweep read the code on `claude/611-switch-on` and changed nothing. The public pages were also checked on production with read-only requests.

| File | What it covers | Prompts |
| --- | --- | --- |
| `public-site-brand.md` | The 70 public page files: 11 redesigned, 22 live in English with the ai-governance look, 5 on old templates, 32 live only under a locale prefix (`/es/careers` and others), 2 small leaks | 0 to 10 |
| `learner-glitches.md` | Missing message keys, raw identifiers, the projects dump, the learner home, the Learn page, tutor names outside homework help (D12), old components on switched-on learner pages | P1 to P7 |

## Why each problem happens

- **ai-governance and 58 other public pages.**
  - `AIVO_FEATURE_ONE_PRODUCT_PUBLIC_SITE` swaps only the header and footer. A page body changes only where that page checks the flag itself, and 11 do.
  - ai-governance still renders `components/gate3/PublicPages.tsx`: cream and sage bands, green Manrope headings, purple Georgia italic.
  - `(approved-marketing)` is the older cream site, not the new direction.
  - The new direction is in `components/public-site/*`: cool `#F9F8FE` page, white cards, ink `#28233F` text and buttons, violet for brand moments, blue focus, Inter. Sources: D1, D11 and D15, and `one-product/BRIEF.md`.
- **Key paths on the projects page.**
  - The server sends 8 response methods (`writing`, `drawing`, `diagram`, `photo_of_physical_work`, `audio`, `selection`, `aac`, `scribed`). The messages have keys for only drawing, audio, text and photo, in every locale.
  - next-intl has no fallback set up, so production prints the key path.
  - The card also prints the raw subject key and every subject × method pair: 16 × 8 = 128 lines.
  - Voice request values (17) and the photo state `deleted` have no keys either.
- **The learner home.**
  - It is the legacy home (`TodayScreen`), not the Stage home. `TodayGate` falls back to it whenever the learner-stage check is false: a Clerk, LTI or impersonation session, a failed or slow flag read, or a tenant flag that is off.
  - The 30-second poll turns any failed read into false, so the home can change design during a session.
  - It shows the planner's own state ("may be incomplete", "Check the plan again", "How Aivo made this plan") and the Discovery review wording hard-coded in English (`composer.ts:1003-1011`). It also shows tutor names and art.
- **The Learn page.**
  - `/learner/stages` renders `StagesClient` with no switch in front of it.
  - A subject-first Learn page does not exist yet: Codex CX3-5 and Antigravity AG3-1 are unbuilt, and the server half, DV2-8, is held at Gate B.
  - The mobile equivalent is `Tutors.tsx`.
  - Tutor names or art appear in 40+ places outside homework help, including the new Stage home and the in-lesson chat.

## Who does what

The owner asked on 17 Dec for these fixed and added to #611 before its CI run, and for prompts to share with the other agents so the work goes in parallel. Each agent owns its own files (listed in its prompt), so the branches merge cleanly. The rules for all of them are in `RULES.md`.

| Agent | Prompt file | Work |
| --- | --- | --- |
| Codex | `prompt-codex.md` | Public prompts 1, 2, 3 and 6: trust sub-pages and legal hub (ai-governance first), the trust statements, legal documents, family entry and `/start` |
| Devin | `prompt-devin.md` | D7 to the approved lines first, then public prompts 7, 4 and 5: locale redirects, company, blog, contact, Aivo Pad, partners, institutions |
| Antigravity | `prompt-antigravity.md` | Learner P4, P6, P5 and part of P7, web and mobile: the home, no tutors outside homework help, a Subjects Learn page, portfolio and downloads |
| Lead (Claude Code) | this file | Public prompts 0 and 8: the CSS stop-gap and the shared leaks. Learner P1, P2 and P3, and P7 for projects and voice: a key for every server value in every locale, no key path ever printed, the projects page, voice. Then public prompt 9 (CI guards), the D7 client fallback, integration and local verification of every branch, and one push to #611 |

## Questions for the owner (recommendations from the lead)

1. **Projects, portfolio and voice are on in production.** D12 item 6 says they stay off. Commit `3374e0801` (the #611 switch lines) turns `AIVO_FEATURE_LEARNER_PROJECTS_PORTFOLIO` and `AIVO_FEATURE_LEARNER_VOICE` on. Recommendation: turn both off in production until P2 and P3 land, and keep D12's four destinations. This is a production line, so the owner makes the change. **Answered 17 Dec:** "keep projects and voice on, fix them instead" (D12 amended).
2. **The learner switches before B6.7 is deployed.** B6.6's condition is that no learner switch goes on until B6.7 ships. B6.7 is built on `claude/611-switch-on` but not deployed. D7 is approved but not built, and C3 / D4 and C2 are open. Recommendation, unchanged: `AIVO_FEATURE_LEARNER_STAGE_V1` and `AIVO_FEATURE_LEARNER_EXPERIENCE_V2` off in production until those are met. **Answered 17 Dec:** "Keep them on".
3. **A fallback that never prints a key path** (P1). Recommendation: approve. A missing key shows the English text, or nothing, and logs the key.
4. **A new flag `AIVO_FEATURE_LEARNER_SUBJECTS_V1`, default off**, so the client-only Subjects page (P5) can replace the tutor roster. Recommendation: approve. The server projection (DV2-8) stays a separate Gate B line.
5. **Public pages with no approved sample** (trust sub-pages, legal, about, contact, blog, Aivo Pad, partners, `/start`). Recommendation: build them from the approved shell and patterns now, rather than wait for new samples.
6. **Violet or ink buttons on `/start` and Aivo Pad.** Recommendation: ink, as D1 says for adult actions; the prompts leave one constant to flip.
7. **Aivo Pad colour values.** The hex values that are device finishes shown to buyers are content. Recommendation: keep them.
8. **Trust sub-pages.** Recommendation: keep them as separate pages, so no URL changes.
9. **English-only trust and legal copy.** Recommendation: translate it into the ten locales, as a follow-up after the redesign.
10. **The redirects under locale prefixes** (public prompt 7, a route change). Recommendation: approve. Today `/es/careers` and 31 other locale URLs still serve the old site.
