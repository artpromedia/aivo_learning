# Tailwind v4 mapping

The designs are written in literal inline CSS so no interpretation is needed. This table is the shortcut for porting them to the repo's Tailwind v4 setup. Anything absent here should be written as an arbitrary value rather than approximated.

## Theme extension

Add to the Tailwind v4 `@theme` block (values are the canonical tokens from `colors_and_type.css`):

```css
@theme {
  --font-heading: 'Fredoka', ui-rounded, system-ui, sans-serif;
  --font-body: 'Nunito', ui-sans-serif, system-ui, sans-serif;

  --color-primary: #7C3AED;
  --color-primary-light: #A78BFA;
  --color-primary-dark: #5B21B6;
  --color-secondary: #06B6D4;
  --color-accent: #F59E0B;

  --shadow-purple: 0 25px 50px -12px rgba(88, 28, 135, 0.40);
  --shadow-purple-lg: 0 25px 50px -12px rgba(107, 33, 168, 0.50);
  --shadow-selected: 0 20px 25px -5px rgba(124, 58, 237, 0.15);

  --radius-pill: 9999px;
  --radius-card: 1.5rem;      /* 24px */
  --radius-panel: 1.25rem;    /* 20px */
  --radius-field: 0.875rem;   /* 14px */
}
```

## Utility mapping

| Design CSS | Tailwind |
|---|---|
| `background:#fff; border:1px solid #F1F5F9; border-radius:24px; padding:24px` | `bg-white border border-slate-100 rounded-3xl p-6` |
| `border:2px solid #7C3AED; background:#FBFAFF` | `border-2 border-primary bg-[#FBFAFF]` |
| `border:1px dashed #CBD5E1` | `border border-dashed border-slate-300` |
| `box-shadow:0 1px 2px rgba(15,23,42,.05)` | `shadow-sm` |
| `box-shadow:0 20px 25px -5px rgba(15,23,42,.1), …` | `shadow-xl` |
| `box-shadow:0 25px 50px -12px rgba(88,28,135,.40)` | `shadow-purple` (theme) |
| `linear-gradient(135deg,#7C3AED,#9333EA)` | `bg-gradient-to-br from-primary to-purple-600` |
| `linear-gradient(180deg,#F5F3FF,#fff)` | `bg-gradient-to-b from-violet-50 to-white` |
| `border-radius:999px` | `rounded-full` |
| `max-width:1200px; margin:0 auto; padding:0 24px` | `mx-auto max-w-[1200px] px-6` |
| `max-width:1100px` | `max-w-[1100px]` |
| `padding:clamp(48px,6cqw,88px) 24px` | `px-6 py-[clamp(48px,6cqw,88px)]` (needs `@container` on the section) |
| `font-size:clamp(30px,4.6cqw,58px); line-height:1.08; letter-spacing:-.02em` | `text-[clamp(30px,4.6cqw,58px)] leading-[1.08] tracking-[-0.02em]` |
| `font-weight:800; letter-spacing:.12em; text-transform:uppercase` | `font-extrabold tracking-[0.12em] uppercase` |
| `display:grid; grid-template-columns:repeat(auto-fit,minmax(240px,1fr)); gap:14px` | `grid grid-cols-[repeat(auto-fit,minmax(240px,1fr))] gap-3.5` |
| `border:1.5px solid #E2E8F0; border-radius:14px; padding:11px 14px` | `border-[1.5px] border-slate-200 rounded-[14px] px-3.5 py-[11px]` |
| focus `border-color:#7C3AED; box-shadow:0 0 0 3px rgba(124,58,237,.15)` | `focus:border-primary focus:ring-[3px] focus:ring-primary/15 focus:outline-none` |
| `backdrop-filter:blur(6px)` | `backdrop-blur-sm` |
| `rgba(255,255,255,.92)` + blur | `bg-white/90 backdrop-blur-lg` |
| `transform:translateY(-2px)` on hover | `hover:-translate-y-0.5` |
| `transition:all .2s` | `transition-all duration-200` |
| `white-space:nowrap` | `whitespace-nowrap` |
| `text-wrap:pretty` | `text-pretty` |
| `overflow-x:auto` + `min-width:760px` child | `overflow-x-auto` + `min-w-[760px]` |

## Logical properties (required for RTL)

| Design CSS | Tailwind |
|---|---|
| `inset-inline-start` | `start-*` |
| `inset-inline-end` | `end-*` |
| `margin-inline-start` | `ms-*` |
| `margin-inline-end` | `me-*` |
| `padding-inline-start` | `ps-*` |
| `padding-inline-end` | `pe-*` |
| `border-start-*` | `border-s-*` |
| `text-align:start` | `text-start` |

**Never** port these as `left` / `right` / `ml` / `mr` / `pl` / `pr` / `text-left`. RTL correctness depends on it, and the marketing axe/RTL check asserts it.

## Container queries

The designs size type and section padding against the **container**, not the viewport (`cqw`). Two acceptable ports:

1. Put `@container` on the section wrapper and keep the `clamp(..., Ncqw, ...)` values verbatim. Preferred — the design and the implementation stay literally identical.
2. Replace each clamp with the pre-computed responsive steps in `PIXEL-SPEC.md` §2. Use this only where a container context is impractical.

Do not silently swap `cqw` for `vw` — the two diverge inside padded containers and at zoom.

## Fonts

```html
<link href="https://fonts.googleapis.com/css2?family=Fredoka:wght@400;500;600;700&family=Nunito:wght@400;500;600;700;800&display=swap" rel="stylesheet">
```

Headings use Fredoka at 600 (card titles) or 700 (H1/H2). Body uses Nunito at 400/700/800. Weight 800 Nunito carries every eyebrow, chip, and label — do not substitute 700.
