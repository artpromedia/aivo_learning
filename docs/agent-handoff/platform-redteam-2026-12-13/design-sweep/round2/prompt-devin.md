# Devin: D7 client half, mobile

Read `../RULES.md` first; it applies in full. You built the D7 server half; this is the native
client for it. Antigravity builds the web client in parallel from `prompt-antigravity.md`; read it,
because the two must behave the same.

```
git fetch origin && git switch -c devin/611-d7-mobile origin/claude/611-switch-on
```
Push only to `devin/611-d7-mobile`. No pull request, no Actions. Report to the lead.

## Build (native only)
1. **A native renderer for every template the V2 planner can serve**: every entry of
   `ACTIVITY_TEMPLATES_V2` with `plannerEnabled: true` (15 new `@1` and 5 `@2`) and the V1 templates
   it still plans. Reuse today's native part renderers where the part kind and carrier already exist
   (`apps/mobile/src/components/lessonShell*.tsx`, `StepActivity*`, `P4NativeWorkbench`,
   `P7Native`). Build native widgets for the new carriers: place on a line, highlight in a passage,
   find on a map, echo a rhythm, run the steps, fix the bug, test and improve, share out, split into
   parts. Each works with touch, switch scanning (`ScanTarget`) and VoiceOver/TalkBack.
2. **The six beats** in the native lesson chrome for a V2 session, from the server's slot-to-beat
   map; the same `learner.lesson.beats.*` keys as web. Agree the key names with Antigravity through
   the lead (the lead merges the message files); if you add a key first, put it in all ten locales.
3. **Declare both keys on native only when 1 and 2 are complete**, in the React Native branch of
   `apps/web/src/lib/lesson-shell/clientCapabilities.ts` (`navigator.product === "ReactNative"`).
   Leave the web branch alone; Antigravity owns it. Keep the native return a literal: the e2e
   probe's drift guard reads it.
4. **Tests first, failing on today's code** (jest, `apps/mobile/src/__tests__`):
   - a test that reads the V2 planner's servable templates from the package and fails if native has
     no renderer for one;
   - the native declaration carries both keys, and removing a renderer fails the first test;
   - render tests for each new native widget: keyed answer, switch scan, accessibility labels;
   - a V2 session: six beats, Muse `s7` unscored; a V1 session unchanged with the declaration on.
   - If a Maestro flow covers the lesson, list what it would need; do not edit `.maestro/` lanes
     without telling the lead.

## Not yours
The older-server fallback (the lead's, in `apps/web/src/lib/api/*`), web components, server code
unless a contract is missing (then stop and tell the lead), flags and overlays.

## Checks before you push
From `apps/mobile` (link `node_modules` the way you did for B6.7 if needed, and remove the link
afterwards): `pnpm exec tsc --noEmit -p .`, the jest suites you touched and
`src/__tests__/components`, and `node --experimental-strip-types --test "src/__tests__/**/*.test.ts"`.

## Report
`design-sweep/round2/report-devin.md`: commits, each template and its native renderer, every run
with counts, what you could not run.
