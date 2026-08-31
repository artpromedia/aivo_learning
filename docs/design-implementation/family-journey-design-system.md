# Family adaptive-learning journey — design-system foundation

Source package: `design_handoff_family_journey/` (hub + Stations 1–3 canvases,
`handoff/01-TOKEN-MAP.md`, `02-COMPONENT-INVENTORY.md`, `03-API-MAPPING.md`,
`04-ACCEPTANCE.md`).
Implements: the shared role identity system, the ten-state status grammar, the
Station 1A setup home, and the web/native primitives every later station
composes from.

---

## 1. What this is

The handoff's composition rule is the whole point of the package:

> pages assemble from these pieces only; new UI = new inventory entry +
> token-map rows, or it doesn't ship.

So this change ships the *foundation* rather than a set of screens: one token
group, one grammar library, one component barrel, and the first station built
entirely out of them. Everything below is shared by web and native — the pure
modules literally, through the `@/*` alias apps/mobile already maps to
`apps/web/src`, and the colours through the same `journey` token group compiled
to CSS custom properties for web and to typed literals for React Native.

| Layer | Web | Native |
|---|---|---|
| Colour | `--journey-*` (62 vars) | `NATIVE_TOKENS.journey` → `JOURNEY` in `@mobile/theme` |
| Grammar | `apps/web/src/lib/journey/*` | the same files, via `@/lib/journey/*` |
| Components | `apps/web/src/components/journey/*` | `apps/mobile/src/components/journey/JourneyChips.tsx` |

## 2. The two hard rules the code enforces

**One truth.** `buildSetupChecklist()` is the only place the setup home's
rows, groups, progress numbers and gate come from, and it is a pure projection
of `AdaptiveOnboardingProjectionV1`. `gate.locked` is exactly
`!projection.canStartBaseline`; `progress` is counted once over the same item
list the groups render. A component that wanted to disagree with the server
would have to be given different numbers, and there is nowhere to get them.

**Status is never colour alone.** Every chip renders a decorative
(`aria-hidden`) glyph plus a localized word; `journey-tokens.test.ts` holds
every ink at ≥ 4.5:1 on its own wash, and `journey-ds.test.tsx` asserts the
word is present for all ten states and all fifteen invite states.

## 3. Deliberate divergences from the artboards

Both are recorded here because the handoff asks for defects to be filed rather
than silently absorbed.

1. **Learner role chip.** The hub artboard draws the learner chip as
   `#ECFDF5 / #A7F3D0 / #047857` — which *is* the `complete` status chip. A role
   chip that reads as a status chip defeats the grammar, so the implementation
   follows `01-TOKEN-MAP.md`'s own learner row instead (`role.learner-wash`
   `#E4F6F0`, ink `#0F766E`), and the star glyph plus the role word carry the
   distinction from teacher. Filed as a design defect against the hub canvas.
2. **Expired chip border.** The artboards draw `#FED7AA`;
   `01-TOKEN-MAP.md` instructs "border → adopt `warnBorderPeach` #FCD9A8 at
   build". The token map wins.

## 4. Rows the artboard shows and this build does NOT

The Station 1A artboard lists an **"Account & consent"** row and a **"device
check"** row. The canonical projection carries neither, and inventing a
client-side "✓ done" for a consent record is exactly the class of claim this
work exists to remove. `buildSetupChecklist` therefore emits neither, and
`setup-checklist.test.ts` pins that ("never emits a row the projection has no
source for"). Adding them is a server change first: the projection needs a
consent stage and a device-check stage before the UI may show them.

Similarly, the design's ◔/○ distinction on the row tile is modelled as
`ChecklistRowIcon` (an eleventh *tile* glyph, `not_started`) rather than an
eleventh chip state, so the chip grammar stays at ten.

## 5. What changed in existing surfaces

- **`ParentHomeV2` first-run.** When the canonical projection answers, the
  first-run card now renders `SetupHomeStation` — the server-derived checklist,
  the real stepper, one progress bar and the explained gate — instead of the
  five hand-written rows. The hand-written ladder remains only as the degraded
  path for a projection read that failed.
- **`parent.home.firstRun.stepBaseline`** said "Take the 15-minute baseline
  together" in all ten locales. The journey forbids countdowns (effort is a
  task size), so the minutes are gone from every locale.
- **Mobile station bar.** `StationBar` painted every dot before the current
  index as done — index arithmetic, not truth. It now reads
  `stationDotStates(phase, stages)`: `complete` only where the projection says
  complete, `visited` for a station this device moved past, and no ✓ at all
  when the projection has not answered.
- **Contributor role cards** (web + native) now render the canonical
  `RoleBadge`, so "other parent or guardian" is visibly a guardian on both
  platforms.

## 6. Files

```
packages/design-tokens/tokens.json              root.journey (62) + native.journey (62)
packages/design-tokens/src/journey-tokens.test.ts
apps/web/tailwind.config.ts                     journey.* colour bindings
apps/web/src/lib/journey/roles.ts               6 roles, server-role aliasing, disciplines
apps/web/src/lib/journey/status-grammar.ts      10 states, row tiles, effort, confidence
apps/web/src/lib/journey/invite-states.ts       15 invite states + recovery actions
apps/web/src/lib/journey/setup-checklist.ts     THE checklist projection
apps/web/src/lib/journey/routes.ts              action → existing surface
apps/web/src/components/journey/*               13 primitives + Station 1A
apps/web/src/app/onboarding/setup/page.tsx      Station 1A route
apps/mobile/src/components/journey/JourneyChips.tsx
apps/mobile/src/components/onboarding/onboardingProgress.ts   stationDotStates
apps/web/messages/*.json                        parent.journey — 168 keys × 10 locales
```

## 7. Tests

| Suite | What it locks |
|---|---|
| `packages/design-tokens/src/journey-tokens.test.ts` | 6 roles × 4 slots, 10 statuses × 3 slots, AA contrast on every chip, role wash ≠ status wash |
| `apps/web/src/lib/journey/journey-grammar.test.ts` | guardian aliasing, red only for real failure, the 15 invite states, seat/resend rules |
| `apps/web/src/lib/journey/setup-checklist.test.ts` | gate copied verbatim, one progress number, no invented rows, blocker anchoring, action routing |
| `apps/web/src/components/journey/journey-ds.test.tsx` | icon+word in all states, no dead-end failure state, no disabled Continue, catalog keys resolve |
| `apps/web/src/components/journey/SetupHomeStation.test.tsx` | exactly one progressbar, guardian in the required group, loading ≠ empty ≠ unavailable |
| `apps/mobile/src/__tests__/journey-parity.test.ts` | native imports the SAME grammar modules; station dots claim complete only from server truth |

## 8. Not in this change

Stations 4–7 (readiness/handoff, baseline runtime, profile review + Brain,
lesson + recommendations) ship against the same grammar when their canvases
land; the handoff marks them "Queued". The Station 2 assessment runtime and the
Station 3 records pipeline keep their current implementations — extracting
their private inner components (`RoleAssessmentRunner`, `IepIngestionFlow`) into
inventory entries is the next mechanical step and is deliberately separated from
this foundation so the two can be reviewed apart.
