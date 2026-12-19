# Codex: the one-product screens behind switches that are on but do nothing

From the lead. Read `learner-switch-on/README.md` first; every rule there holds. Branch from
`claude/611-switch-on`; push to `codex/611-one-product` only. No pull request, no Actions,
no staging.

## Why

#611 turns five one-product switches on in production: `AIVO_FEATURE_ONE_PRODUCT_PUBLIC_SITE`,
`_ACCESS`, `_FAMILY`, `_EDUCATOR` and `_IEP`. `evidence/switch-blockers.md` records that no page
calls their readers (`apps/web/src/lib/one-product/area-flags.ts`), so turning them on changes
nothing a user sees. The D15 gate was answered on 15 Dec as recommended for every choice but 13
(the name), and Phase B is open for areas 1, 3, 4 and 5 (`one-product/BRIEF.md` section 8).

This work does **not** hold the learner design. It joins #611 only if it is ready and reviewed when
B6.7 is; otherwise it follows in its own pull request.

## Work

For each of areas 1, 3, 4 and 5, smallest first:

1. Wire the area's reader into the page or layout it governs, drawing the rebuilt screen when the
   switch is on and today's screen when it is off. Use the approved D15 choices only; choice 13
   (the name) stays open, so keep today's name.
2. Tests that fail first: the switch off draws today's screen, the switch on draws the rebuilt one,
   with the same data and the same permissions. No change to who can open a page; if one seems
   needed, stop and report.
3. Run the web suite with the switches off and with `scripts/ci/switch-on/switches-on.env`.

No data change, migration or route without its own Gate B line. Choices 18 to 27 (IEP) are "Keep as
is": the rebuilt IEP screens draw today's behaviour.

## Report

`learner-switch-on/report-codex.md`: commits per area, every test run with counts (switches off
and on), and what is not built.
