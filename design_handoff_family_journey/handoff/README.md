# AIVO Family Adaptive-Learning Journey — Engineering Handoff

Source repo: `artpromedia/AIVO-LEARNING-ENTERPRISE-READY@main` · Token source: `packages/design-tokens/tokens.json` · Date: 2026-08-31

## What's in this package
| Path | Contents |
|---|---|
| `00 Journey Hub.dc.html` | Journey map, status grammar, role identity system, station index |
| `01 Family Setup.dc.html` | Station 1 (brief A+B): setup home + add learner — desktop 1440 / tablet 768 / phone 390 + 10 states |
| `02 Assessment and Care Team.dc.html` | Station 2 (C+D+E): parent assessment runtime, contributor cards, invite drawer, 15 invite states, invited-contributor landing flows |
| `03 Records Import.dc.html` | Station 3 (F): records entry, 12-state upload pipeline, claim review (desktop split + phone drawer), bulk accept, finalize receipt |
| `09 Code Alignment.dc.html` | Token + API mapping canvas (this package in visual form) |
| `handoff/01-TOKEN-MAP.md` | Every design literal → tokens.json path → CSS var → Tailwind class |
| `handoff/02-COMPONENT-INVENTORY.md` | Reusable components, variants, states, class recipes |
| `handoff/03-API-MAPPING.md` | Component → endpoint/field/event mapping |
| `handoff/04-ACCEPTANCE.md` | Per-station acceptance criteria + WCAG 2.2 AA checklist |
| `github.md` | Repo association + screen map |

## Viewing the designs
Serve the folder (`python3 -m http.server`) and open any `.dc.html`. Each file is a pannable canvas: artboards at real device widths, state strips, and numbered annotation pins (toggle via the `showAnnotations` tweak).

## Slicing rules (pixel-parity contract)
1. **No literal hexes in app code.** Every color in these artboards resolves to a `tokens.json` entry — build with the Tailwind classes in `apps/web/tailwind.config.ts` (`bg-primary`, `rounded-card`, `shadow-purple`, `text-ink-2`, …). The map is exhaustive: if a literal isn't in `01-TOKEN-MAP.md`, treat it as a defect and file it.
2. **Fonts:** Fredoka = headings (`--font-display`), Nunito = adult body (`--font-body-adult`), Quicksand = learner-facing body (`--font-body-learner`). JetBrains Mono for code chips.
3. **Breakpoints** match `tokens.json breakpoints`: 390 / 768 / 1024 / 1280 / 1440. Artboards are drawn at 1440, 768, 390; 1280/1024 interpolate (max-width containers, no layout swaps between 1024–1440).
4. **Focus ring:** 2px, offset 2, `--aivo-primary` (`focus.*` tokens). **Targets:** ≥44px web (`nav.tap-min`), ≥48px native/primary CTAs (`native target.min`).
5. **One readiness truth:** every progress/blocked surface projects `GET /api/assessments/baseline/:learnerId/readiness` — never compute progress client-side (see `03-API-MAPPING.md`).
6. Prior DC handoffs in the repo (`design_handoff_aivo_lms/`) used the same file format — the existing intake pipeline applies.

## Status
Stations 1–3 + hub are token-exact and mapped. Stations 4–7 (readiness/handoff, baseline runtime, profile review/brain, lesson/recommendations) follow the same grammar and will ship with the same annotations.
