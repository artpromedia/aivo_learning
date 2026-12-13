# Gate C responsive redlines

Open [Responsive redlines](https://aivo-studio-design-review.iamofem1.chatgpt.site/circle/#redlines) in the private review. Select a role, size and direction. Each comparison renders the corresponding home screen in the actual design frame with fictional data. A measurement button locates the same element in all three frames. The enlargement preserves the original layout viewport. Use Open workspace for interactions at the selected width.

The inspector reads the rendered header height, first destination size, workspace padding, title size, first content card padding and corner radius after fonts are ready. Values use unscaled CSS pixels. A visible scrollbar may reduce content width. These measurements describe the selected screen and do not certify WCAG conformance.

| Example | Phone | Tablet | Desktop |
| --- | --- | --- | --- |
| Viewport | 390 × 844 | 820 × 1080 | 1280 × 900 |
| Workspace start and end padding | 12 px | 18 px | 32 px |
| Workspace top padding | 18 px | 22 px | 30 px |
| Workspace bottom padding | 24 px | 22 px | 40 px |
| Base card padding | 15 px | 20 px | 24 px |
| Base card radius | 20 px | 20 px | 20 px |
| Main navigation | Icons above words | Separate row | Inline with identity |
| Navigation minimum height | 59 px | 48 px | 48 px |
| New workspace title | 24 px | 28 px | 28 px |

The desktop workspace has a maximum outer width of 1224 px. The header row caps at 1352 px. Between 961 and 1120 px the logo contracts, with a 24 px body inset. From 961 through 1150 px the three new workspaces hide destination icons to preserve readable labels. At 960 px navigation moves below the identity. At 740 px the main navigation stacks pictures above words. The body side inset is 14 px from 456 through 740 px, 12 px from 356 through 455 px, and 9 px at 355 px and below. At 375 px and below the header hides the role text. Adult controls use a 44 px base minimum with 48 px primary actions, 14 px button radii and a 4 px blue focus outline offset by 3 px. Embedded learner targets retain the 64 px specification.

## Content exceptions

- The parent dashboard stacks at 740 px viewport width and shortcuts use one column at 415 px. Dashboard cards use a 17 px inset at tablet width.
- The teacher workspace collapses the two-column layout at 900 px of available content width. At 730 px tables become labeled rows. Form fields stack at 510 px.
- Therapist caseload columns stack at 820 px of available content width. At 530 px the visit time sits above its action and prompt labels appear below icons.
- The caregiver workspace uses two columns from 744 px of available content width. At 460 px and below, card padding is 16 px and actions span a row. At 320 px and below, decorative art hides and card padding reduces to 14 px.
- Direction follows logical start and end. The RTL example retains English copy. Test localized strings, especially the longest navigation labels and document titles, separately.

Source order matters. Load adult/base.css, then adult/app.css, then the role styles. The parent frame also loads family/family.css. Treat component-specific insets as overrides of the base values above. The interactive redlines use live rendered values wherever there is an override.
