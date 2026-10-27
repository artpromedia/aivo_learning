# Review fixes — confirmed findings on the BX01/BX04/BX05 commits (2026-10-25)

An adversarial multi-agent review of commits e0c2d779 (BX01), ae04e42b (BX04)
and 4816ee38/b12957ef (BX05) produced 24 confirmed findings (deduplicated:
18). Every one is fixed on this branch; none was deferred. Where a fix rides
inside the BX03 commit (three live in `routes/lesson-shell.ts`, which BX03
rewrites around), it is marked (†).

## learning-svc / lesson-shell (BX01 class)

1. **P1 — masteryAfter blanket-writes under every declared graph id**
   (`graph-evidence.ts`): the whole-session estimate was written under EVERY
   declared `graphSkillIds` entry while outcomes keyed only the primary —
   K-2 entry templates' secondary PreK ids collected durable evidence from
   sessions with zero outcomes on them (phantom mastered/regressed states, a
   free "distinct skill" for the upward delivery rule). `masteryAfterKeys`
   is now the PRIMARY only (bridge constructs keep keying their own per-step
   evidence). Pinned in `tests/graph-evidence.test.ts`.
2. **P2 — practice_only homework key leaked into upward-rule snapshots** (†)
   (`routes/lesson-shell.ts`): past-session `masteryAfter` keys were lifted
   into snapshot signals unfiltered, so "Guided homework support" (and now
   `open:<slug>`) could count toward the upward rule's distinct-skill floor.
   Snapshots now admit only REAL graph nodes of the tutor's subject.
3. **P2 — below-band graph annotations** (`packages/lesson-shell`):
   `nova.right-angles.v1` (grade 4) declared grade-2 `ccss-math.2.G.A.1`
   ("recognise shapes") — semantically wrong and outside every serving
   window; annotation removed (declared graph gap). `atlas.
   continents-and-oceans.v1` dropped its grade-K secondary for the same
   reason (its grade-3 primary stays). `nova.coordinate-plane.v1`'s grade-5
   node is semantically exact one band below and stays. The registry test
   now ENFORCES band reach (node grade ∈ [template low − 1 .. band top]) —
   it caught the atlas case the review had not named.
   **Coverage-matrix consequence, stated:** nova×2 record flips S → P and
   servedRole=target 46 → 45 in `docs/release/coverage-matrix.json`. That S
   was FALSE — it was earned by the wrong annotation serving grade-4 angle
   content to a grade-2 learner as "bound". The committed baseline was
   regenerated with the honest numbers (S 56 → 55); the BX05 gate re-run is
   green against it, and its union rule (below) would now catch a silent
   drop of this kind.
4. **P2 — goal card could claim an untaught objective with no trace** (†)
   (`routes/lesson-shell.ts` + `tests/b23-honest-grade-serving...`): a
   BRIDGE serve shows the planner objective by design, but when the walked
   skill was itself the bridge the warm-up trace emptied out. A bridge card
   now ALWAYS carries a warm-up (the served lesson's own title when the
   bridge list is empty), and the C2 test re-pins the full card (role
   bridge, exact goal text, non-empty warmUp, goal ≠ served objective).
5. **P2 — sync rewards echo blocked completion ~15 s when engagement-svc was
   down** (`mastery-signal-emitter.ts`): the echo call now makes ONE attempt
   with a 2 s bound (the outbox remains the durable path), and the replay
   path server-side now echoes the ORIGINAL award (see engagement fix 7), so
   a drain-first race no longer shows "+0 XP".
6. **P2 — quarantined completions advertised XP that nothing would ever
   award** (†) (`routes/lesson-shell.ts`): a quarantined completion's
   lesson-completed event is suppressed (correct), but the session row still
   wrote `xpEarned: stars×10`. It now writes 0.
   **Remaining gap, stated:** there is still no revalidation re-award hook —
   when an incident resolves, saved-work sessions stay unawarded. Needs its
   own prompt (tracked as a new gap).
7. **P2 — coverage:matrix --check iterated only current tutors**
   (`evals/coverage-matrix.ts`): the gate now walks the UNION of baseline
   and current tutors/grades; a baseline cell with no current measurement is
   itself a regression ("S → MISSING"), so renaming or dropping a tutor can
   no longer silently remove its cells from the gate.

## engagement-svc (BX04 class) — all 13 confirmed findings fixed

1. **P0/P1 — public XP mint**: only 3 genuinely client-reportable event
   types remain postable (sel_checkin, break_activity, daily_login); the
   other 11 answer the existing `server_awarded_event` refusal. Client pings
   require an `evidenceRef`, are idempotent per (learner, type, ref) through
   the 0342 partial-unique mechanics, and carry per-day caps (429).
2. **P1 — `/api/engagement/events` XP bypass**: client-chosen XP refused
   loudly; server-awarded types refused; the route mints zero XP (no
   legitimate caller existed — grepped).
3. **P1 — non-atomic lesson-completed consumer**: the whole consumption
   (award + streak + badges + quests + leaderboard + audit) is one
   transaction with the idempotency gate inside it; redelivery heals.
4. **P1 — racy level-event idempotency**: migration 0344 adds a unique index
   on badges(learner_id, badge_type) (existing rows deduped) and the insert
   itself is the gate (onConflictDoNothing) — concurrent deliveries land
   exactly one badge + one milestone XP.
5. **P1 — leaderboard NULL-scope upsert never conflicted**: 0344 adds the
   partial unique index (learner_id, scope) WHERE scope_id IS NULL (existing
   duplicates deduped); both writers upsert against it; weeklyXp accumulates
   in one row. (Pre-existing, flagged: no weekly reset job exists anywhere.)
6. **P2 — replay moved the daily streak**: streak advance now first-
   consumption-only (pinned: replay leaves current_streak/lastActivity
   untouched).
7. **P2 — replay answered xpAwarded 0**: the replay path reads the recorded
   award and echoes the original (the earlier test pin of 0 WAS the defect).
8. **P2 — evidence-driven quest completion ignored configured rewards**: the
   flip now pays the quest's own xpReward/coinReward (wallet + transaction
   row), exactly once under concurrency.
9. **P2 — quest progress lost update**: pure-SQL atomic `LEAST(100, +25)`
   advance inside the consumer transaction.
10. **P2 — internal writes trusted payload tenant/learner**: learner↔tenant
    pinned before any write; the repo-public dev fallback token is refused
    outside development/test.
11. **P2 — public quest-complete double-award**: `status != 'COMPLETED' …
    RETURNING` is the award gate; the losing racer gets alreadyCompleted.
12. **P2 — forgeable level_up/caught_up badge identities**: the public badge
    route rejects the reserved namespace; the internal path keeps it.
13. **P2 — levels cache crossed callers**: cache keyed by (caller, learner)
    — the upstream fetch forwards the caller's token, so authz runs per
    caller; TTL-pruned, bounded, 5 s upstream timeout.

## Tests run

- engagement-svc: 45 → **57 node:test pass, 0 fail** (+ vitest 3) — new
  `tests/bx04-review-fixes.test.ts` covers every fix incl. Promise.all
  concurrency races; two deliberate re-pins are themselves the fixes
  (replay echo 0 → original; daily_login now carries evidenceRef).
- learning-svc: full suite green after the fixes (see the BX03 run log);
  lesson-shell package 465/465 with the new band-reach registry rule;
  `coverage:matrix --check` green against the regenerated baseline.
- Migrations 0343/0344 applied + down-verified (`db:check:down` 362/362).

## New gaps found (not in the original review)

- No weekly leaderboard reset job exists (weekly_xp accumulates forever).
- No quarantine-revalidation re-award hook (fix 6 above zeroes the display;
  the award itself still needs a reconciliation path).
- challenge_won / assessment_completed / first_lesson / perfect_score XP
  types now have NO awarding path at all (the client one was the mint; no
  server emitter exists yet) — feature work if the product wants them.
