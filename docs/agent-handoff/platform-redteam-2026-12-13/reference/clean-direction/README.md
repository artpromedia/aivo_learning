# Clean direction, in Aivo's colours

The owner shared a screen recording of a third-party SaaS template ("Avero", an AI-agents landing page with a product dashboard) on 2026-12-12 and asked that Aivo's design become this clean while keeping Aivo's colours. The five stills here come from that recording. They are a reference for feel, not material to copy.

## Not to copy

- The template's name, logo, illustrations, copy or exact layouts. Its own footer says "Sample pricing shown for template purposes": it is a sold template. If the owner wants to use its code or assets, the licence is bought and recorded first; otherwise agents use it as reference only.
- Its logo wall ("Loved by teams shipping with AI" over invented company names). Aivo pages show only customers and claims that can be verified, or none.

## What makes it read as clean (observed in the stills)

1. **Neutral canvas, white surfaces.** A cool off-white page; pure white cards with large radii and a soft, wide shadow. Almost no visible borders or coloured fills.
2. **One accent, used rarely.** Everything is black, white and grey. A single blue-violet appears only on the "Popular" tag, the checkmarks of the featured plan, the "Running" status and the dot in each section chip.
3. **Near-black primary buttons** with a soft drop; white secondary buttons with a hairline.
4. **One sans-serif family.** Large headlines with tight tracking, two short lines, the first line a shade lighter than the second. Grey body text in one or two sentences.
5. **The same section rhythm every time:** small chip, headline, one-sentence subhead, content. Generous space between sections.
6. **A floating pill navigation bar:** inset white bar, three links, one call to action.
7. **Grey illustrations built from UI fragments,** with one checkmark as the only accent.
8. **Calm data UI:** KPI tiles with label, big number and a small icon tile; table rows as soft rounded rows; status pills in grey ("Done"), black ("Review") and accent ("Running").
9. **Restraint:** few icons, thin line icons inside soft white tiles, no gradients.

## Translated into Aivo

| Slot in the reference | Aivo value | Contrast (computed) |
| --- | --- | --- |
| Single accent | V2 violet `#6331C8` for buttons, links, selection and the featured state; brand violet `#7C3AED` (`primary` in `packages/design-tokens`) for the logo and brand marks | `#6331C8` 7.5:1 on white; `#7C3AED` 5.7:1 on white, 5.4:1 on `#F9F8FE` |
| Focus ring | V2 blue `#1649AD`, the only non-violet hue in the interface besides status colours | to be listed by Codex |
| Near-black primary button | V2 ink `#28233F` (violet-tinted near-black), white label | 15.0:1 |
| Muted text | V2 muted `#5D5671` | 6.9:1 on white |
| Canvas | V2 page `#F9F8FE` (keeps a trace of violet) | n/a |
| Success, warning, error | Existing semantic tokens (for example green `#076748`, 6.9:1), always with an icon and text | per token |

This keeps Aivo's violet: the reference's one accent slot is a blue-violet already, so Aivo violet drops into it. What changes is how much colour each screen carries. One part needs the owner's word (DECISIONS D1): today's live warm theme also uses a cream page (`#FFFAF1`) and forest-green ink (`#143F35`); the table above follows V2 instead. If the owner counts forest and cream as Aivo's colours, Codex samples a variant with forest ink on cream and the same restraint.

Proposal for Codex to sample at Gate A (owner chooses): on adult surfaces, ink primary buttons with violet reserved for brand moments, selection and the featured state; on learner surfaces, the one dominant action ("Start") in violet so children recognise it.

## Learner guardrails (where the reference must not be followed)

The reference is a marketing page for adults. On learner surfaces, and anywhere a neurodiverse or low-vision user works, these rules win:

- **No blur-in or scroll-reveal motion.** The recording shows headlines and cards fading in from a blur as they scroll in. Learner surfaces and low-stimulation mode use no entrance motion. Adult and marketing pages may use short fades only, never blur on text, and none under `prefers-reduced-motion`.
- **Every text colour passes 4.5:1.** The reference's chart axis labels measure about 3.3:1 in the recording (approximate, from a compressed frame).
- **Shadows never carry a boundary alone.** Cards keep a 1 px border that appears in forced-colours and high-contrast modes, and wherever the shadow is too faint to see.
- **Icons carry labels on learner surfaces.** The reference's icon tiles have none.
- **Sizes:** learner body text at least 18 px and targets at least 64 px (V2); adult body text at least 16 px and targets at least 44 px. The reference's 14 to 15 px body text is too small for learners.
- **Status is never colour alone:** the grey, black and violet pills also need text and, for learners, an icon.
- **Nothing appears on hover only.**
- **Type for young learners is a Gate A question (DECISIONS D1).** The reference's clean feel depends on one neutral sans. V2 uses Fredoka headings and Nunito body for the learner register. Codex samples the learner Home both ways so the owner can choose.

## Where it applies

| Surface | How much of the direction |
| --- | --- |
| Marketing site (`apps/web` public routes), help centre, shop | Fully, within the guardrails on motion and contrast |
| Parent, teacher and therapist web | Fully; the V2 parent views already follow most of it |
| District and school admin, platform admin | Fully; the reference dashboard is close to what these consoles need |
| Learner web and mobile | The calm: neutral canvas, white cards, one accent, fewer persistent controls. Not the small type, unlabelled icons or motion |

## Stills

- `01-product-dashboard.jpg`: KPI tiles, chart, recent-runs table, agent cards, sidebar
- `02-feature-cards.jpg`: section chip, two-line headline, feature cards with grey UI illustrations
- `03-pricing.jpg`: two plan cards, featured plan accent
- `04-faq.jpg`: numbered accordion
- `05-closing-cta-footer.jpg`: closing call to action, footer with large faded wordmark
