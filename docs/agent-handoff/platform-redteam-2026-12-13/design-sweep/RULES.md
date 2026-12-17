# Rules for every design-sweep prompt

From the lead (Claude Code). The owner's instruction, 17 Dec: "I want these fixed and added to 611
before we run the PR". The owner's rule on Actions: only the lead runs Actions or opens a pull
request; every other agent reports to the lead first.

1. **Branch.** `git fetch origin && git switch -c <agent>/611-sweep-<topic> origin/claude/611-switch-on`.
   Push only to that branch (`git push -u origin <agent>/611-sweep-<topic>`). Never push to
   `claude/*`, `main`, `release/*` or a tag, and never force-push.
2. **No pull request, no Actions, no staging or production.** Do not start, re-run or cancel a
   workflow. Change no flag line, K8s overlay, workflow, visual baseline, `scripts/ci/*` coverage
   list, claims registry or `DECISIONS.md`: those are the lead's. Where a prompt needs one, say so in
   your report and the lead adds it.
3. **Stay in your files.** Each prompt file lists the files it owns. If you need a file another
   agent owns, stop and tell the lead rather than editing it. New message keys go only under the
   namespaces your prompt names, so the lead can merge the message files.
4. **Tests first.** Write each new test so it fails on today's code, then make it pass. Never skip,
   disable, loosen or delete a test, and never lower a floor. If an existing assertion pins
   behaviour your prompt changes, replace it with one for the new behaviour and list it.
5. **No copy changes** beyond what your prompt names. Move existing strings verbatim. Every new
   learner string gets a key in `apps/web/messages/en.json` and the other nine locales; mark a
   locale you could not translate as English in your report, never leave it missing.
6. **Stop and report** if the work needs a migration, a new route, a contract change or a
   permission change that your prompt does not name.
7. **Commits.** Conventional subject starting lower-case (commitlint `subject-case`), body lines of
   at most 100 characters, trailer `Lane: <agent>`. No model names in commits or files.
8. **Before you push,** run the checks your prompt names, plus from `apps/web`:
   `pnpm exec tsc --noEmit -p .` and the vitest files you touched; for mobile, from `apps/mobile`:
   `pnpm exec tsc --noEmit -p .` and the jest suites you touched.
9. **Report.** Write `docs/agent-handoff/platform-redteam-2026-12-13/design-sweep/report-<agent>.md`
   on your branch: commits, every test run with counts, what you did not run, and anything you
   need from the lead or the owner. Then tell the owner it is pushed, so they can tell the lead.

**Owner choices the prompts assume** (the lead's recommendations in `README.md`; the owner may
change them before the work is integrated): build pages with no approved sample from the approved
shell and patterns; ink buttons on `/start` and Aivo Pad (one constant to flip); keep Aivo Pad
device-finish colours; keep the trust sub-pages as separate pages; no translation of the
English-only trust and legal copy yet; a missing message key never prints its path; a new flag
`AIVO_FEATURE_LEARNER_SUBJECTS_V1`, default off, for the Subjects Learn page; the locale redirects.

**Answered by the owner:** "keep projects and voice on, fix them instead" (17 Dec; DECISIONS.md, D12
amendment). Projects, portfolio and voice are not retired: P7 is done in full, not the minimum.
