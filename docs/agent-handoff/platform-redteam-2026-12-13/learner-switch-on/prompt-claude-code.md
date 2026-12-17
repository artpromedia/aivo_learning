# Claude Code (the lead): integrate the learner switch-on into #611

Read `learner-switch-on/README.md` first. You are the only agent that pushes to #611, runs Actions,
touches staging or deploys. Every production run, switch line, setting or secret needs the owner's
approval of that line.

## Branches

- Base for the agents: `claude/611-switch-on` (no pull request; pushing to it starts no CI).
- #611: `claude/production-design-switches`. Push to it **once**, when every item below is merged
  into `claude/611-switch-on` and verified locally. Pushing dismisses the approval from
  `iamofemeofem`; say so to the owner when you push.

## Work, in order

1. **D7 proposal.** When Devin pushes `switch-on/proposal-v2-eligibility.md`, read it against the
   code, check that every migration, route, contract and permission change is listed as its own
   line, and put it to the owner in one message with your recommendation per line. Record the
   answer word for word in `DECISIONS.md` (D7) and `lead-status.md`, then tell Devin and Antigravity.
2. **Review each agent branch** (`devin/611-switch-on`, `antigravity/611-switch-on`,
   `codex/611-one-product`): read the diff, rerun its tests, check each test fails on the base
   first. Merge into `claude/611-switch-on` only what holds; send the rest back with the reason.
3. **Local verification of the whole set**, as for #611:
   - `node --test scripts/release/__tests__/*.test.mjs` and `scripts/ci/__tests__/*.test.mjs`;
   - the verify-static and k12-curriculum-gates replay from `ci.yml`;
   - web and mobile suites with switches off and with `scripts/ci/switch-on/switches-on.env`;
   - learning-svc DB suites on a local Postgres 16 (`pnpm --filter @aivo/db run db:migrate`,
     then `tests/run-tests.sh`), brain-svc pytest, the lesson-shell and pedagogy suites;
   - regenerate the adaptive policy and its derived ledgers if any values file moved.
4. **The learner switch lines in #611.** `AIVO_FEATURE_LEARNER_STAGE_V1` and
   `AIVO_FEATURE_LEARNER_EXPERIENCE_V2` stay in #611 only if, at push time:
   B6.7 is merged and verified; D7 is approved and built (for EXPERIENCE_V2); the crisis resources
   list (C3 / D4) is the owner's and signed off; and the clinical lead has confirmed C2. If any is
   missing, take that switch's production lines out of #611 and tell the owner which item holds it.
   Do not decide this yourself beyond those recorded conditions.
5. **One push to #611**, then watch CI. Triage each failure to its root cause; one re-run per job
   at most; never skip or loosen a check. Merge only on the owner's word and a clean state.
6. **Production** needs staging certification of the merge commit and the owner's approval of the
   run and of each switch line (D21). Migrations run 472 still blocks the post-rollout verdict
   until GitHub Support clears it.

## Records

`DECISIONS.md`, `lead-status.md`: the owner's messages word for word, each merge, what was verified
and what was not.
