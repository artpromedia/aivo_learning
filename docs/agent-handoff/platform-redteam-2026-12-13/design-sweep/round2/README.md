# Design sweep, round 2: what is left before the one push to #611

From the lead (Claude Code), 17 Dec. The owner: "I thought all of these should have been done …
give me multi agent prompts for fixing them".

Base for every lane: `origin/claude/611-switch-on` at `9f6796939` or later (the round-1 work of
all three agents, integrated and checked by the lead). Every rule in `../RULES.md` applies:
your own branch only, no pull request, no Actions, no staging or production, tests first, report.

| Who | Prompt | Branch | What |
|---|---|---|---|
| Codex | `prompt-codex.md` | `codex/611-guards` | Public prompt 9: the tests that stop off-brand public pages from coming back |
| Antigravity | `prompt-antigravity.md` | `antigravity/611-d7-web` | D7 client half, web: the six beats and every V2 template the planner can serve |
| Devin | `prompt-devin.md` | `devin/611-d7-mobile` | D7 client half, mobile: the same on the native app |
| Lead | this file | `claude/611-switch-on` | The B2 fallback, translating the lesson screens' fixed English, the CI lists, the Subjects switch line, integration, one push |

## Why these were not done in round 1

- Prompt 9 and the D7 fallback were the lead's. Integrating round 1 found a learner bug and 31
  outdated tests first; those took the time.
- The D7 client half waited for the owner's D7 answer (17 Dec) and for Devin's server half, which
  was only correct at `8aabb8a78`.
- The fixed English on the lesson screens was found during integration.

## The lead's part

1. **B2 fallback (first, before the clients declare anything).** Add `learner_experience_v2` and
   `supported_activity_contract` to `PREPARE_DROPPABLE_CAPABILITIES`
   (`apps/web/src/lib/api/lesson-shell.ts`) and `RECONCILE_DROPPABLE_CAPABILITIES`
   (`apps/web/src/lib/api/profile-visibility.ts`). `capabilitiesWithoutRejected` today drops only keys
   whose value is `true`; it must also drop `supported_activity_contract: "v2"`, and drop the two keys
   together, once. Tests: an older server's `unrecognized_keys` refusal naming either key gets one
   retry without both; any other refusal gets none. Native uses the same file.
2. **Fixed English on learner screens.** Move every hard-coded learner string in
   `components/learner/lesson-shell/*` (`LessonStateScreen.tsx`, `LessonShellClient.tsx`,
   `LessonPausedScreen.tsx`, `GameStepPanel.tsx` and any others the scan finds) and the native lesson
   screens to message keys, in all ten locales. A scan test fails on a JSX text node or a string
   literal assigned to a title, sub, label or aria-label in those folders that is not a key.
3. **CI lists for prompt 9.** `apps/web/src/components/public-site` goes into the strict lists in
   `scripts/ci/design-ratchets.json`; Codex's Playwright spec is registered in its e2e lane.
4. **The Subjects switch line** (`AIVO_FEATURE_LEARNER_SUBJECTS_V1`), only with the owner's word.
5. **Integration.** Review each lane against its prompt, merge, run every suite and check locally,
   update #611's description (its `## Flag changes` section), push to #611 once.
