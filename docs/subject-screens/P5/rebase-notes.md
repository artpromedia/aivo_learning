# P5 PR2-stack rebase notes

The P5 changes were ported onto the PR2 stack without replacing P2/P3 work.
This note records the conflicts encountered while applying the P5 patch and the
additive resolutions.

## Conflicts and resolutions

| File | Conflict | Resolution |
| --- | --- | --- |
| `apps/mobile/src/components/stage/kit/kitNativeUi.tsx` | P3 changed `ScanTarget` to use `asChild`; P5 adds presentation-variant state and scanning plus periodic-table accessibility actions. | Kept `asChild`; connected native controls to P5's variant context for one-at-a-time locking and scan highlighting; forwarded `accessibilityActions` through the button wrapper. |
| `apps/web/src/app/design-system/learning-patterns/LearningPatternsGallery.tsx` | P3 adds Nova cards, gallery controls, and domain fixtures; P5 adds the science card group and card renderers. | Preserved P3 imports, controls, domain cards, and `P3Gallery`; added the science fixtures/group, pattern badges, localized card labels, model switch, and `ScienceActivity` card renderer. Both `domainCards` and `scienceCards` remain in the all-cards view. |
| `packages/content-pack/src/scene-spec.ts` | P3 adds proof-graph/mathlab validation; P5 adds `scienceActivity` and its constraints. | Kept the P3 proof-graph/mathlab refinements and added P5's mutual-exclusion check plus `scienceActivity` allowance for manipulate/order scenes. |
| `docs/subject-screens/notation.md` | The P3 decision already owns the shared notation file; P5's standalone file would overwrite it. | Preserved the existing P3 text verbatim and appended the P5 chemistry, units, canonicalization, and RTL sections. |

## Additive integration

- P5's ten locale fragments are owned at
  `docs/subject-screens/P5/messages-fragments/`. The scoped web provider merges
  `learningPatterns.science` alongside the existing P3 fragment. The native
  resolver now exposes the P5 science namespace alongside P3's math namespace.
- Scene-client projection, content-pack/lesson-shell exports, gallery fixtures,
  pattern coverage, lesson-shell dispatch, band dispatch, capture harness,
  coverage matrix, and exception matrix retain the PR2 entries and add the P5
  science entries.
- P5 introduces no server-held scene fields, so no
  `e2e/utils/steps.ts` synchronization patch is needed. The separate main patch
  therefore excludes that file and all normal web/mobile message catalogs.
- The normal catalog merge is shipped separately from the main P5 port so it
  can add the owned fragment without replacing any existing locale keys.
