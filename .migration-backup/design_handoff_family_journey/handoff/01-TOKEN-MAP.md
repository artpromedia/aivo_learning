# 01 · Token map — design literal → tokens.json → CSS var → Tailwind

Token source: `packages/design-tokens/tokens.json` (web CSS vars + typed RN objects). Tailwind bindings: `apps/web/tailwind.config.ts`. "native" = the `native.color` block (RN + exact-hex utilities on web).

## Brand & interactive
| Literal in designs | Token | CSS var | Tailwind |
|---|---|---|---|
| #7C3AED primary / guardian | `brand.600`, `role.parent` | `--aivo-primary` | `bg-primary` `text-primary` `ring-primary` |
| #8B5CF6 → #7C3AED CTA gradient | `gradient.brand` | `--grad-primary-from/-to` | `bg-gradient-primary` |
| #6D28D9 hover deep | `brand.700` | — | `hover:to-purple-700` per DS |
| #5B21B6 purple ink | `brand.800` | `--aivo-primary-dark` | `text-primary-dark` |
| #A78BFA light accent | `brand.400` | `--aivo-primary-light` | `text-primary-light` |
| #F5F3FF / #DDD6FE in-progress chip | `session.resumed-bg/-border` | — | exact hex utilities |
| #EDE9FE selected halo | native `primaryWashDeep` | — | `ring-[#EDE9FE]` |
| purple CTA shadow | `shadow.purple` | `--shadow-purple` | `shadow-purple` |

## Role identity (icon + label + color, never color alone)
| Role | Accent | Wash | Border | Text on wash |
|---|---|---|---|---|
| Parent/guardian ⬤ | `role.parent` #7C3AED | `role.parent-wash` #EFEAFB (chips drawn #F5F3FF = `session.resumed-bg`) | #DDD6FE | `brand.800` #5B21B6 |
| Teacher ◆ | `role.teacher` #0D9488 (bars, avatars) | `role.teacher-wash` #E4F6F0 | #A7E5D5 (native `successBorderStrong`) | `focus-scope.fg` #0F766E — 4.9:1 |
| Caregiver ✦ | `role.caregiver` #B45309 (on white) | `role.caregiver-wash` #FBEFD9 | #F3E3C2 (native `warnBorderTan`) | native `warnInkDeep` #92400E — 6.2:1 |
| Therapist ✚ | `role.therapist` #BE185D | drawn #FDF2F8 (native `dangerWashPink`); badge alt `role.therapist-wash` #FCE7F3 | #FBCFE8 (native `dangerBorderPink`) | #BE185D |
| Learner ★ | `role.learner` #0D9488 | `role.learner-wash` #E4F6F0 | — | #0F766E |
| School decision-maker ▣ | drawn indigo #4338CA / #EEF2FF / #C7D2FE (native `indigoDeep`, `infoWash` family) | | | |

## Status grammar
| State | fg / bg / border | Token |
|---|---|---|
| ✓ Complete | #047857 / #ECFDF5 / #A7F3D0 | `session.saved-*` |
| ● In progress | #6D28D9 / #F5F3FF / #DDD6FE | `session.resumed-*` (fg `brand.700`) |
| ◔ Waiting / ◈ Needs decision | #B45309 / #FFFBEB / #FDE68A | `status.warn-fg` + native `warnWashCream` / `warnBorder` |
| ✕ Failure (delivery, unsafe, apply) | #B91C1C / #FEF2F2 / #FECACA | native `dangerInkDeep` / `dangerWash` / `dangerBorder` |
| ◷ Expired | #C2410C / #FFF7ED / #FED7AA | native `warnInkOrange` / `warnWashPeach`; border → adopt `warnBorderPeach` #FCD9A8 at build |
| 🔒 Blocked · ⊘ Revoked/Suspended | #6F6759 / #F1ECE2 / #E4D9C2 | `status.locked-fg/-bg` + native `warnBorderStone` |
| Required chip | #FFF on #1A1A2E | `fg.inverse` on native `toastNavy` |
| Optional chip | #475569 on #FFF, dashed #CBD5E1 | `slate.600` / `slate.300` |
| ◌ Preparing / skeleton | #F3F1FA blocks + `animation.shimmer` | `dur`, `ease.out` |

## Neutrals & canvas
| Literal | Token | Note |
|---|---|---|
| #FBFAFE artboard canvas | `marketing.footer-surface` | app pages may use `canvas-cool` #F4F1FA |
| #1A1A2E headline ink | native `toastNavy` | body ink at build: `--fg-1` (`.theme-cool` #1C1733) |
| #6B6485 secondary text | ≈ `marketing.footer-fg` #6B6383 | build with `.theme-cool --fg-3` #5B5470 |
| #8A82A0 tertiary | `.theme-cool fg.4` | `text-muted-faint` |
| #E2DCF0 / #ECE7F6 lavender borders | `.theme-cool border.default` / native `border` | |
| #334155 / #475569 / #64748B | `slate.700/600/500` | `text-ink-2`, `--fg-3` |
| #E2E8F0 / #CBD5E1 | `slate.200/300` | `border-default` |
| #F8FAFC | `slate.50` | `--aivo-surface` |
| Dark invite hero #1A1A2E→#312E5A→#1F4A57 | build as `aivo.surface-dark` + `hero-glow-violet/cyan` radials | `bg-hero` + `bg-hero-glow-*` |

## Type
| Use | Font | Token |
|---|---|---|
| H1–H4, stepper labels | Fredoka 600–700 | `font.display` → `--font-display` (`font-display`) |
| Adult body/UI | Nunito 400–800 | `font.body-adult` (`font-body-adult`) |
| Learner-facing surfaces (handoff, baseline, lesson learner view) | **Quicksand** | `font.body-learner` — min body 16px (`native type.bodyMinLearner`) |
| Code chips | JetBrains Mono | `font.mono` |
Sizes map to `fs.*`: page H1 30–34px = `fs-3xl/4xl` · card H2 20–24 = `fs-xl/2xl` · body 13.5–15 = `fs-sm/base` · chips 10.5–12 = `fs-xs`. Adult body floor 14px (`native type.bodyMinAdult`).

## Geometry, elevation, motion
- Radius: chips/CTAs `radius.full` · inputs 12–14px → `rounded-input` (`radius.xl`) · cards 16–20px → `radius.xl`, feature cards `rounded-card` (24) · native `radius.card` 24 / `tile` 18.
- Shadows: cards `shadow.card` · artboard cards `shadow-sm` · drawers/dialogs `shadow.modal` · primary CTA `shadow.purple`.
- Spacing: 4px base — gaps 8/12/16 = `s.sm–md`, card padding 20–28 = `s.lg–xl`, section rhythm `s.2xl`.
- Motion: 200/300ms `ease.out` (`dur.fast/base`), skeleton `animation.shimmer`, entrances `pop-in`/`fade-in`; all collapse under `prefers-reduced-motion` (`motion-reduce:animate-none`).
- Focus: `focus.ring-width` 2px + offset 2, color `--aivo-primary`.
- Targets: `nav.tap-min` 44 (web) · `native target.min` 48 · learner tab 56 · simple 96.
- Breakpoints: `phone-l` 390 · `tablet-s` 768 · `desktop` 1024 · `wide` 1280 · `max` 1440.
