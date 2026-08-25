# W5 — Parent, Family & Student IEP Experience — Implementation Spec

Source: `design_handoff_aivo_redesign/W5 Family IEP Experience.dc.html` (single-file DC prototype: control rail + inline CSS + `DCLogic` component in `<script type="text/x-dc">`). This spec is exhaustive; implementers should not need to reopen the HTML.

---

## 0. Artifact inventory

### External files referenced
| File | Use |
|---|---|
| `./support.js` | DC prototype runtime (head script) |
| `_ds/aivo-learning-design-system-ef9c60ee-de58-41ce-9a36-c83b828bd0aa/colors_and_type.css` | Design-system tokens |
| `_ds/aivo-learning-design-system-ef9c60ee-de58-41ce-9a36-c83b828bd0aa/styles.css` | Design-system styles |
| `_ds/aivo-learning-design-system-ef9c60ee-de58-41ce-9a36-c83b828bd0aa/_ds_bundle.js` | Design-system JS bundle |
| `https://fonts.googleapis.com/css2?family=Fredoka:wght@400;500;600;700&family=Nunito:wght@400;600;700;800&family=Inter:wght@400;500;600;700&display=swap` | Web fonts |

### Image assets
| Path | Where used | Size in UI |
|---|---|---|
| `apps/web/public/assets/aivo-logo-purple.png` | Rail header (alt "AIVO Learning"), in-screen app bar (alt "AIVO") | height 24px (rail), 18px (app bar) |
| `apps/web/public/assets/cloud-coach.png` | Error screen illustration (alt "") | height 70px, opacity 0.9 |
| `apps/web/public/assets/avatar-jay.png` | Jordan chip avatar in app bar (`kidAv`) | 26×26 circle, bg `#EDE9FE`, `center/cover no-repeat` |
| `apps/web/public/assets/avatar-noah.png` | Student screen header avatar (`noahAv`) | 52×52 circle, bg `#ECFEFF`, border 2.5px solid `#FFF`, shadow `0 2px 8px rgba(31,27,22,0.14)` |

### Typography
- **Fredoka** (400/500/600/700): all H1/H2/H3 headings, primary gradient CTAs, the signature line. Weight used: 600 for headings/CTAs.
- **Nunito** (400/600/700/800): all in-screen body content (`screenVars` sets `font-family:'Nunito',sans-serif`); page `body` fallback `'Nunito', system-ui, sans-serif`.
- **Inter** (400/500/600/700): prototype shell only (rail + breadcrumb strip; outermost flex container sets `font-family:'Inter',system-ui,sans-serif`).
- **ui-monospace, monospace**: route pill, fake browser URL, `legalState` code string.

### Global CSS (inline `<style>` in `helmet`)
```css
@keyframes shimmer { 0% { background-position: -400px 0; } 100% { background-position: 400px 0; } }
body { margin: 0; background: #EEF1F6; font-family: 'Nunito', system-ui, sans-serif; color: #1F1B16; }
a { color: #6D28D9; } a:hover { color: #5B21B6; }
button { font-family: inherit; cursor: pointer; }
button:focus-visible { outline: 3px solid #7C3AED; outline-offset: 2px; }
[data-hc="1"] [data-el="card"] { border: 2px solid #1F1B16 !important; box-shadow: none !important; background: #FFFFFF !important; }
[data-ht="1"] [data-hit="1"] { outline: 2px dashed #E11D48 !important; outline-offset: 2px; }
.skel { background: linear-gradient(90deg, #EFEAE4 25%, #F8F4EF 50%, #EFEAE4 75%); background-size: 400px 100%; animation: shimmer 1.4s infinite linear; }
```

### Core color palette (hex, as used)
- Brand purple: `#7C3AED` (primary/CTA/focus), `#6D28D9` (links, CTA gradient end), `#5B21B6` (hover/pressed text), `#C4B5FD`, `#DDD6FE` (purple borders), `#EDE9FE`, `#F5F3FF` (purple tints), `#3B2A6E` (journey current text)
- Warm neutrals (screen surfaces): bg `#FAF7F4`; card border `#EFE8DF`; soft bg `#FAF7F2`/`#F6F1EA`; borders `#F0E9DF`/`#EDE4D8`/`#E4DCD2`/`#DDD2C4`/`#D6CCBE`/`#E7DFD4`/`#EDE7DF`; text ink `#1F1B16`, secondary `#5E5750`/`#6B6459`, muted `#8A847C`/`#989084`/`#B9AFA2`
- Success green: `#047857`, `#065F46`, `#10B981`, `#A7F3D0`, `#ECFDF5`, `#D1FAE5`, `#86EFAC`
- Cyan (student): `#0E7490`, `#0891B2`, `#0369A1`, `#A5F3FC`, `#ECFEFF`, `#BAE6FD`, `#F0F9FF`, `#E0F2FE`
- Amber (caution): `#8A5A00`, `#FFF7E6`, `#F4D9A6`, `#FEF3C7`, `#FDE68A`
- Shell grays (Inter rail): `#EEF1F6` (shell bg), `#FFFFFF`, `#E2E8F0`, `#F1F5F9`, `#F8FAFC`, `#94A3B8`, `#64748B`, `#475569`, `#334155`, `#CBD5E1` (disabled CTA)
- Misc: toast `#1A1A2E`; hit-target debug `#E11D48`; traffic lights `#FCA5A5`/`#FDE68A`/`#86EFAC`; skeleton `#EFEAE4`/`#F8F4EF`

---

## 1. Control rail (prototype shell, left aside)

Aside: width 264px, `flex:none`, bg `#FFFFFF`, `border-right:1px solid #E2E8F0`, column flex.

**Header** (padding `16px 16px 12px`, `border-bottom:1px solid #F1F5F9`, column gap 7px):
- Logo `apps/web/public/assets/aivo-logo-purple.png`, alt "AIVO Learning", height 24px.
- Caption: "W5 — Parent, family & student IEP experience" (12px / 600 / `#64748B`, line-height 1.4).

**Footer** (padding `12px 16px`, `border-top:1px solid #F1F5F9`, 11px / lh 1.5 / `#94A3B8`):
> "Legally careful without legalistic. Plain language without inaccuracy. Warm without patronizing."

**Group headings** style: `padding:12px 6px 5px` (first `14px` top for Device/Access), 10.5px / 700 / letter-spacing 0.08em / `#94A3B8` / uppercase.

**Rail item button** style (fn `item(label, active)`): `display:block;width:100%;text-align:left;border:none;` bg `#EDE9FE` when active else `transparent`; color `#5B21B6` active else `#334155`; weight 700 active else 500; 13px; radius 9px; padding `7px 10px`; margin `1px 0`; hover `background:#F5F3FF`.

**Chip button** style (fn `chip(on)`): border `1.5px solid #7C3AED` on / `#E2E8F0` off; bg `#EDE9FE` on / `#FFFFFF` off; color `#5B21B6` on / `#475569` off; 700 / 12px / radius 999px / padding `6px 11px`.

### 1a. Rail groups → exact labels and state keys

| Group | Rail label (exact) | `screen` key | Extra state set on click |
|---|---|---|---|
| Journey states | `1 · No IEP yet` | `noiep` | — |
| Journey states | `2 · Evidence collection` | `evidence` | — |
| Journey states | `3 · Draft in team review` | `teamreview` | — |
| Journey states | `4 · Your review needed` | `reviewneeded` | — |
| Journey states | `5 · Nothing needed` | `noaction` | — |
| Journey states | `16 · Active plan` | `active` | — |
| Journey states | `17 · Amendment proposed` | `amendment` | — |
| Journey states | `18 · Superseded plan` | `superseded` | — |
| Understand | `6 · Goal explanation` | `goal` | — |
| Understand | `7 · Progress explanation` | `progress` | — |
| Understand | `19 · Documents & history` | `docs` | — |
| Act | `8 · Request a change` | `req` | `reqStep: 0` |
| Act | `9 · Track my request` | `track` | — |
| Act | `10 · Recommendation decision` | `rec` | — |
| Act | `11 · Meeting preparation` | `meeting` | — |
| Consent & signature | `12 · Consent` | `consent` | — |
| Consent & signature | `13 · Decline consent` | `decline` | — |
| Consent & signature | `14 · Signature` | `sign` | `aff: {}, signed: false` (resets checkboxes) |
| Consent & signature | `15 · Confirmation` | `confirm` | — |
| Student | `20 · Student participation` | `student` | — |

Note: rail label for screen 3 is "3 · Draft in team review" but the breadcrumb `screenLabel` is "3 · Draft under team review" (see §6 registry).

### 1b. "Device" chips (state key `dev`)

| Chip label | `dev` key | w×h | kind | narrow? |
|---|---|---|---|---|
| `Web 1440` | `web1440` | 1440×900 | web | no |
| `Tab landscape` | `tabL` | 1194×834 | tab | no |
| `Tab portrait` | `tabP` | 834×1100 | tab | no |
| `Phone 390` | `ph390` | 390×844 | ph | **yes** (`narrow = w < 700`) |

### 1c. "Access & variants" chips

| Chip label | State toggled | Effect |
|---|---|---|
| `Large text` | `big` (bool toggle) | 1.22× type scale (see §8) |
| `Español` | `lang` toggles `"en"` ↔ `"es"` | Spanish strings via `T(en, sp)` |
| `High contrast` | `hc` (bool toggle) | Sets `data-hc="1"` on screen root → all `[data-el="card"]` get `border:2px solid #1F1B16`, no shadow, white bg |
| `Loading` | `screen: "loading"` | Skeleton state (session/data state) |
| `Offline` | `screen: "offline"` | Home + offline banner |
| `Error` | `screen: "error"` | Error state |
| `48px targets` | `ht` (bool toggle) | Sets `data-ht="1"` → every `[data-hit="1"]` control gets `outline:2px dashed #E11D48; outline-offset:2px` (QA overlay verifying touch targets) |

**Support profiles / age bands:** this prototype has **no** Standard/Supported/Low-Verbal/Non-Verbal/Pre-Symbolic rail and **no** age-band selector. The audience/register dimension it does model is: parent/guardian view (Tanya Mills viewing Jordan, Grade 4) vs. student self-view (Noah, Grade 10, screen `student`) — see §7.

---

## 2. Breadcrumb strip (above device frame, prototype shell)

Container: `width:100%;max-width:1300px`, row, gap 8px, margin-bottom 12px, 12.5px `#64748B`, wraps.
- `{{screenLabel}}` — 700 / `#334155` (e.g. "5 · Home — nothing needed")
- separator `·` (aria-hidden)
- `{{devLabel}}` = `DEV[dev].label + " · " + w + "×" + h` (e.g. "Web 1440 · 1440×900")
- Right-aligned route pill: `{{routeLine}}` in `ui-monospace,monospace` 11px, bg `#FFFFFF`, border `1px solid #E2E8F0`, radius 999px, padding `4px 10px`, color `#475569`.

## 3. Device frame

- `outerStyle`: `width:(w*scale)px;height:(h*scale)px;position:relative` where `scale = min(1, canvasW / w)`, `canvasW = main.clientWidth - 60` (recomputed on window resize; initial 1100).
- `innerStyle`: real w×h, `transform:scale(scale); transform-origin:top left; background:#FAF7F4; border-radius:34px` (phone) / `14px` (others); `box-shadow:0 24px 60px rgba(26,26,46,0.16); overflow:hidden; display:flex; flex-direction:column; border:1px solid #E2E8F0`.
- **Web chrome** (only `kind === "web"`): 40px bar, bg `#FFFFFF`, `border-bottom:1px solid #EDE7DF`, padding `0 14px`; three 10px traffic-light dots `#FCA5A5` / `#FDE68A` / `#86EFAC` (aria-hidden); centered URL pill (max-width 430px, bg `#F5F2EE`, radius 999px, padding `5px 14px`, 11.5px `#8A847C`, monospace) showing `aivo.app{{routeLine}}` (e.g. `aivo.app/family/jordan`).
- **Phone status bar** (only `kind === "ph"`): 26px, bg `#FAF7F4`, `space-between`, padding `0 16px`, 11px / 700 / `#5E5750`; left "9:41", right "𝗹𝗹𝗹 ▮" (aria-hidden).
- Tablet kinds get neither bar.

## 4. Shared in-screen chrome (all screens)

Screen root: `data-el="screen"`, `data-screen-label`, `data-hc`, `data-ht`; style `flex:1;min-height:0;display:flex;flex-direction:column;background:#FAF7F4;position:relative;overflow:hidden;font-family:'Nunito',sans-serif` plus CSS vars (§8).

### 4a. App top bar
Bg `#FFFFFF`, `border-bottom:1px solid #EDE7DF`, row, gap 10px, padding `9px 16px`, wraps.
1. Logo (18px, alt "AIVO").
2. If `screen === "student"`: pill `Student view — Noah` — 11px / 800 / `#0E7490`, bg `#ECFEFF`, border `1px solid #A5F3FC`, radius 999px, padding `3px 10px`.
3. Else (all other screens): child chip — bg `#F6F1EA`, radius 999px, padding `3px 12px 3px 4px`; avatar `kidAv` (26×26 circle, `#EDE9FE` + `avatar-jay.png` cover) + name `Jordan · Grade 4` (12px / 800 / `#5E5750`).
4. Spacer.
5. `🔊 Listen` (ES: `🔊 Escuchar`) — `aria-label="Read this page aloud"`, min-height 44px, padding `0 13px`, radius 999px, border `1.5px solid #E4DCD2`, bg `#FFF`, 800 / 12px / `#5E5750`. Behavior: toast "Reading this page aloud…" (ES "Leyendo esta página en voz alta…") and `speechSynthesis.speak(new SpeechSynthesisUtterance(homeTitle || screenLabel))` in try/catch.
6. `🌐 English` / when Spanish active `🌐 Español ✓` — same style; toggles `lang`.
7. Big-text toggle: content `A` + `A` (second at 15px), `aria-pressed`, min-height 44px, min-width 48px, padding `0 10px`, radius 999px; off: border `1.5px solid #E4DCD2`, bg `#FFF`, color `#5E5750`; on: border `#7C3AED`, bg `#EDE9FE`, color `#5B21B6`; 800 / 11px. Toggles `big`.

All three buttons carry `data-hit="1"`.

### 4b. Status banner (`role="status"`, `data-el="soft"`)
Row under top bar, gap 10px, padding `9px 16px`, 13px / 700, wraps; `border-bottom:1.5px solid {banBc}`. Only two screens set it:
- **Offline** (`screen === "offline"`): text EN "You're offline. You can read everything — asking questions and signing need a connection." / ES "Sin conexión. Puede leer todo; preguntar y firmar requieren conexión." Bg `#FFF7E6`, border `#F4D9A6`, text `#8A5A00`. No action button.
- **Superseded** (`screen === "superseded"`): text EN "Historical copy — version 2, replaced Sep 8, 2026. Read-only." / ES "Copia histórica: versión 2, reemplazada. Solo lectura." Bg `#F6F1EA`, border `#E4DCD2`, text `#5E5750`. Action button (right-aligned, min-height 40px, padding `0 14px`, radius 999px, border `1.5px solid #E4DCD2`, bg `#FFF`, 800 / 12px, color `#5E5750`): EN "Go to active plan" / ES "Ir al plan activo" → `screen: "active"`.

### 4c. Toast
`say(t)`: sets `toast`, auto-clears after **3400 ms** (timer reset on each call). `role="status"`, fixed, `bottom:22px;left:50%;transform:translateX(-50%)`, bg `#1A1A2E`, color `#FFF`, radius 999px, padding `11px 20px`, 13.5px / 700, shadow `0 10px 30px rgba(26,26,46,0.35)`, `z-index:50`, `max-width:80vw`. (Rendered in the shell, outside the device frame.)

### 4d. Content viewport
`flex:1;min-height:0;overflow:auto` — every screen body scrolls inside the frame.

---

## 5. State model & data rules (JS)

```js
state = { screen: "noaction", dev: "web1440", lang: "en", big: false, hc: false, ht: false,
          legalOpen: false, reqStep: 0, reqTopic: 0, declinePick: -1, aff: {}, signed: false,
          toast: "", canvasW: 1100 };
```

Rules encoded:
- `es = lang === "es"`; `T(en, sp)` returns Spanish only when `es`.
- `narrow = device.width < 700` (true only for Phone 390).
- Type scale multiplier `bt = big ? 1.22 : 1`.
- Home detection: `sHome = screen ∈ {noiep, evidence, teamreview, reviewneeded, noaction, active, amendment, superseded} OR screen === "offline"`. Offline renders the **`noaction`** home variant plus the offline banner.
- `legalOpen` panel only renders when `legalOpen && sHome`; toggled by "What the school calls this".
- Journey step rendering: `done = i < hv.j`, `cur = i === hv.j` (per-variant `j`, §6.1).
- Request wizard: `reqStep` 0/1/≥2 gate steps 1/2/3; **step-3 condition is `reqStep >= 2`**; progress dots always show 5 (`aria-label="Step {reqStep+1} of 5"`); Next label from `["Continue", "Review my request", "Send to the team"]` (index `min(reqStep,2)`; ES: index 1 "Revisar mi solicitud", index 2 "Enviar al equipo"; index 0 stays "Continue" untranslated). At `reqStep >= 2`, Next fires toast "Request sent ✓ — track it under “Track my request”" (ES "Solicitud enviada ✓") and sets `{ screen: "track", reqStep: 0 }`. Back decrements (floor 0), only shown when `reqStep > 0`. `reqTopic` single-select (default index 0).
- `declinePick` single-select, default −1 (nothing selected).
- Signature gate: `aff` is a map of checked affirmation indices; `affAll = Object.keys(aff).length === 3`. Sign button `disabled = !affAll`; enabled bg `linear-gradient(135deg,#7C3AED,#6D28D9)` cursor pointer, disabled bg `#CBD5E1` cursor not-allowed. Clicking while incomplete → toast "Please check the three statements first — or ask us anything" (ES "Marque las tres declaraciones primero"). When complete → `{ signed: true, screen: "confirm" }`. `signName` renders "Tanya Mills" only when `signed` (so the sig line is empty until signed; rail entry to `sign` resets it).
- Scaling: `canvasW` measured from `<main>` width − 60, on mount + window resize.
- Read-aloud uses Web Speech API (`speechSynthesis`), wrapped in try/catch.

---

## 6. Screens registry (routes) and per-screen spec

`SCRN` registry — `screenLabel` (breadcrumb) and `routeLine` (route / deep link):

| # | key | screenLabel | route |
|---|---|---|---|
| 1 | `noiep` | `1 · No IEP yet` | `/family/jordan` |
| 2 | `evidence` | `2 · Evidence collection` | `/family/jordan` |
| 3 | `teamreview` | `3 · Draft under team review` | `/family/jordan` |
| 4 | `reviewneeded` | `4 · Parent review needed` | `/family/jordan` |
| 5 | `noaction` | `5 · Home — nothing needed` | `/family/jordan` |
| 6 | `goal` | `6 · Goal explanation` | `/family/jordan/goals/reading` |
| 7 | `progress` | `7 · Progress explanation` | `/family/jordan/progress` |
| 8 | `req` | `8 · Request a change` | `/family/jordan/request` |
| 9 | `track` | `9 · Track change request` | `/family/jordan/requests/14` |
| 10 | `rec` | `10 · Recommendation decision` | `/family/jordan/recommendations/3` |
| 11 | `meeting` | `11 · Meeting preparation` | `/family/jordan/meetings/next` |
| 12 | `consent` | `12 · Consent` | `/family/jordan/consent` |
| 13 | `decline` | `13 · Decline consent` | `/family/jordan/consent/decline` |
| 14 | `sign` | `14 · Signature` | `/family/jordan/signature` |
| 15 | `confirm` | `15 · Confirmation` | `/family/jordan/signature/done` |
| 16 | `active` | `16 · Active plan` | `/family/jordan` |
| 17 | `amendment` | `17 · Amendment proposed` | `/family/jordan` |
| 18 | `superseded` | `18 · Superseded plan` | `/family/jordan/versions/2` |
| 19 | `docs` | `19 · Documents & history` | `/family/jordan/documents` |
| 20 | `student` | `20 · Student participation` | `/student/noah/plan` |
| 21a | `loading` | `21a · Loading` | `/family/jordan` |
| 21b | `offline` | `21b · Offline` | `/family/jordan` |
| 21c | `error` | `21c · Error` | `/family/jordan` |

Unknown key falls back to `noaction`'s registry entry.

---

### 6.1 HOME template (screens 1–5, 16–18, and offline)

Layout (inside content viewport): column, `padding:var(--pad)`, `gap:var(--gap)` (18px), `max-width:860px`, centered, `box-sizing:border-box`. Region order:
1. **Heading block**: H1 `{{homeTitle}}` (Fredoka 600, `var(--h1)`, `#1F1B16`) + subline `{{homeSub}}` (`var(--body)` / 600 / `#6B6459`, margin-top 4px).
2. **Journey card** (`data-el="card"`, aria-label "Where things are"): bg `#FFFFFF`, border `1px solid #EFE8DF`, radius `var(--rad)` (22px), padding `var(--cardpad)`.
   - Header row (margin-bottom 14px): label EN "Where things are" / ES "Dónde estamos" (12px / 800 / ls 0.05em / uppercase / `#989084`); right link-button EN "What the school calls this" / ES "Cómo lo llama la escuela" (borderless, 12px / 800 / `#6D28D9`, underline, min-height 40px) → toggles `legalOpen`.
   - Journey grid: `grid-template-columns: repeat(4,1fr)` (narrow: `1fr 1fr`), gap 8px. 4 steps, each a tile (column, gap 4px, padding 12px, radius 16px):
     - Current (`i === j`): bg `#EDE9FE`, border `2px solid #C4B5FD`, color `#3B2A6E`; dot bg `#7C3AED` color `#FFF`.
     - Done (`i < j`): bg `#ECFDF5`, border `1px solid #A7F3D0`, color `#065F46`; dot bg `#A7F3D0` color `#047857`; mark `✓`.
     - Todo: bg `#FAF7F2`, border `1px dashed #E4DCD2`, color `#8A847C`; dot bg `#EFE8DF` color `#989084`; mark = step number.
     - Dot: 24×24 circle, 11px / 800, centered. Name 800 / 13px / lh 1.3; sub 11.5px / 600 / opacity 0.8 / lh 1.4.
   - Journey step names/subs (EN / ES):
     1. "Gathering information" / "Reuniendo información" — "evidence & evaluations" / "evidencia y evaluaciones"
     2. "Draft ready for team review" / "Borrador en revisión del equipo" — "teachers & therapists comment" / "maestros y terapeutas comentan"
     3. "Your review & decisions" / "Su revisión y decisiones" — "questions, changes, consent" / "preguntas, cambios, consentimiento"
     4. "Signed and active" / "Firmado y activo" — "supports are delivered" / "los apoyos se entregan"
   - **Legal detail panel** (when `legalOpen`; `data-el="soft"`): margin-top 12px, bg `#F8FAFC`, border `1px solid #E2E8F0`, radius 14px, padding `11px 14px`, 12.5px / 600 / `#475569` / lh 1.6. Copy: "The school's detailed status: **`DRAFT_TEAM_REVIEW — awaiting 2 staff comments`** (bold, monospace). In plain words: {legalPlain}" where legalPlain EN = "the draft is written, and two teachers still need to add their comments before it comes to you." / ES = "el borrador está escrito y faltan dos comentarios del personal antes de llegar a usted." (Note: same status string on every home variant in the prototype.)
3. **"What needs me" card** (`data-el="card"`, aria-label "What needs me"): bg `#FFFFFF`, radius `var(--rad)`, padding `var(--cardpad)`; when it has a CTA (`naA` non-empty): border `1.5px solid #DDD6FE`, shadow `0 10px 28px rgba(124,58,237,0.10)`; otherwise border `1.5px solid #EFE8DF`, no shadow. Content row (gap 12px, wraps): icon emoji 26px; text block (min-width 200px): title `{{naTitle}}` (Fredoka 600 `var(--h3)` `#1F1B16`), body `{{naBody}}` (`var(--body)` / 600 / `#5E5750` / lh 1.55). Optional CTA button (`data-el="cta"`): min-height 52px, padding `0 22px`, radius 999px, bg `linear-gradient(135deg,#7C3AED,#6D28D9)` (hover `linear-gradient(135deg,#6D28D9,#5B21B6)`), color `#FFF`, Fredoka 600 16px, shadow `0 8px 20px rgba(91,33,182,0.3)`, self-centered. Optional note strip `{{naNote}}`: 12.5px / 700 / `#8A5A00`, bg `#FFF7E6`, radius 12px, padding `9px 12px`, margin-top 10px.
4. **Two info cards** (only when variant `cards: true`): grid `1fr 1fr` (narrow `1fr`), gap 12px. Each `data-el="card"`, white, border `1px solid #EFE8DF`, radius `var(--rad)`, padding `14px 16px`, column gap 7px; kicker 12px / 800 / ls 0.05em / uppercase / `#989084`; headline 800 / `var(--body)` / `#1F1B16`; sub 12.5px / 600 / `#6B6459`; pill button min-height 44px, padding `0 15px`, radius 999px, 800 / 12.5px.
   - **Next meeting** card: kicker EN "Next meeting" / ES "Próxima reunión"; headline "Thu Sep 3 · 3:30 PM" / "Jue 3 sep · 3:30 PM"; sub "Annual review · interpreter arranged" / "Revisión anual · intérprete confirmado"; button "Get ready" / "Prepararse" (border `1.5px solid #DDD6FE`, bg `#F5F3FF`, color `#5B21B6`) → `screen: "meeting"`.
   - **Recent progress** card: kicker "Recent progress" / "Progreso reciente"; headline "Reading: 62 → 78 words/min" / "Lectura: 62 → 78 palabras/min"; sub "Updated 2 days ago · from weekly checks" / "Actualizado hace 2 días"; button "See progress" / "Ver progreso" (border `1.5px solid #A7F3D0`, bg `#ECFDF5`, color `#047857`) → `screen: "progress"`.
5. **Plan navigation** (only when variant `plan: true`): kicker EN "Jordan's plan, in plain language" / ES "El plan de Jordan, en lenguaje sencillo" (12px / 800 / uppercase / `#989084`, margin-bottom 9px); grid `1fr 1fr` (narrow `1fr`), gap 9px; 8 row-buttons: min-height 56px, row, gap 10px, white bg, border `1px solid #EFE8DF`, radius 16px, padding `10px 13px`, left-aligned; hover `border-color:#C4B5FD;background:#FBFAFF`; emoji 19px + label 800 / 13px / `#1F1B16` + chevron `›` `#B9AFA2`.

   | Emoji | Label EN / ES | Destination |
   |---|---|---|
   | 👤 | "About my child" / "Sobre mi hijo" | toast: "Present levels in plain language — strengths first" |
   | 🎯 | "Goals" / "Metas" | `screen: "goal"` |
   | 🛟 | "Supports & accommodations" / "Apoyos y adaptaciones" | toast: "6 supports, each explained with when and why" |
   | 🧩 | "Services" / "Servicios" | toast: "Who, how often, how long — in minutes and plain words" |
   | 🏫 | "School setting" / "Entorno escolar" | toast: "Where Jordan learns and why (83% in general ed)" |
   | 📈 | "Progress" / "Progreso" | `screen: "progress"` |
   | 🗓️ | "Meetings & decisions" / "Reuniones y decisiones" | `screen: "meeting"` |
   | 📁 | "Documents & history" / "Documentos e historial" | `screen: "docs"` |
6. **Footer action row** (always, gap 10px, wraps): pill buttons min-height 50px, padding `0 18px`, radius 999px, border `1.5px solid #E4DCD2`, bg `#FFFFFF`, 800 / 14px / `#5E5750`:
   - `💬 Ask a question` / `💬 Hacer una pregunta` → toast EN "Message thread opens with the case manager — replies usually within 2 school days" / ES "Se abre un hilo de mensajes con la administradora del caso".
   - `✏️ Request a change` / `✏️ Solicitar un cambio` → `screen: "req"`, `reqStep: 0`.
   - `⬇️ Download the plan` / `⬇️ Descargar el plan` (only when `hasPlan: true`) → toast EN "Accessible PDF of version 3 downloads — large print and Spanish available" / ES "Se descarga el PDF accesible de la versión 3".

#### Home variant matrix (`HV`)

| key | j (journey idx) | icon | cards | plan | hasPlan | note |
|---|---|---|---|---|---|---|
| `noiep` | 0 | 🌱 | no | no | no | — |
| `evidence` | 0 | 🔍 | no | no | no | — |
| `teamreview` | 1 | 🕰️ | yes | yes | yes | — |
| `reviewneeded` | 2 | ⭐ | yes | yes | yes | yes (see below) |
| `noaction` | 3 | ☕ | yes | yes | yes | — (no CTA: `naA: ""`) |
| `active` | 3 | ✅ | yes | yes | yes | — |
| `amendment` | 3 | ✏️ | yes | yes | yes | — |
| `superseded` | 3 | 🗂️ | no | yes | yes | — |

Verbatim variant copy (EN / ES):

**noiep** — title "Welcome, Tanya" / "Bienvenida, Tanya". Sub "Jordan doesn't have an IEP with us yet. Here's how one starts." / "Jordan aún no tiene un IEP con nosotros. Así comienza." naTitle "Nothing is needed from you right now" / "No se necesita nada de usted por ahora". naBody "If you believe Jordan may need extra support, you can request an evaluation — or the school may propose one. Either way, nothing happens without you." / "Si cree que Jordan necesita más apoyo, puede pedir una evaluación." CTA "Request an evaluation" / "Pedir una evaluación" → toast "Evaluation request flow: what it involves, timelines, your rights".

**evidence** — title "Gathering information" / "Reuniendo información". Sub "The team is learning how Jordan learns best." / "El equipo está aprendiendo cómo aprende mejor Jordan." naTitle "One thing needs you: a short questionnaire" / "Una cosa la necesita: un cuestionario corto". naBody "Your view of Jordan at home is evidence too — 10 questions, about 15 minutes, savable partway." / "Su perspectiva de Jordan en casa también es evidencia: 10 preguntas, unos 15 minutos." CTA "Start the questionnaire" / "Comenzar el cuestionario" → toast "Questionnaire opens — 10 questions, save anytime".

**teamreview** — title "A draft is ready" / "Un borrador está listo". Sub "The team is reviewing it now. You can already read it." / "El equipo lo está revisando. Usted ya puede leerlo." naTitle "Nothing is needed from you right now" / "No se necesita nada de usted por ahora". naBody "Teachers and therapists are adding comments through Fri Aug 28. Your review comes next — we'll tell you the moment it's your turn." / "Los maestros están comentando hasta el 28 de agosto. Su revisión sigue después." CTA "Read the draft early" / "Leer el borrador" → toast "Draft opens in plain-language reading mode".

**reviewneeded** — title "Your review, Tanya" / "Su revisión, Tanya". Sub "The team finished. Now the plan needs your eyes." / "El equipo terminó. Ahora el plan necesita su mirada." naTitle "Review draft version 3" / "Revisar el borrador versión 3". naBody "Read it in plain language, section by section. Ask questions or request changes on anything — then decide about consent when you're ready. No deadline pressure from us." / "Léalo en lenguaje sencillo. Haga preguntas o pida cambios." CTA "Start my review" / "Comenzar mi revisión" → `screen: "goal"`. Note strip: "A recommendation is also waiting: one extra reading session. You decide." / "También hay una recomendación esperando: una sesión más de lectura."

**noaction** — title "Good morning, Tanya" / "Buenos días, Tanya". Sub "Everything is on track. Here's the short version." / "Todo va bien. Aquí está el resumen." naTitle "Nothing is needed from you right now" / "No se necesita nada de usted por ahora". naBody "Jordan's plan is active and being delivered. The next scheduled moment is the progress report on Sep 5." / "El plan de Jordan está activo. El próximo informe llega el 5 de septiembre." No CTA.

**active** — title "Jordan's plan is active" / "El plan de Jordan está activo". Sub "Signed Sep 3 · in effect since Sep 8" / "Firmado el 3 de sep · vigente desde el 8 de sep". naTitle "All signatures are in" / "Todas las firmas están". naBody "Version 3 is now the active plan. Services started Sep 8: 4 reading sessions weekly, speech 2×30, OT consult monthly." / "La versión 3 es el plan activo. Los servicios comenzaron el 8 de septiembre." CTA "See what's in the plan" / "Ver el plan" → toast "Plan sections below".

**amendment** — title "A change is proposed" / "Se propone un cambio". Sub "Small update to the active plan — your decision." / "Pequeña actualización del plan activo: usted decide." naTitle "Proposed: move speech to Tuesdays" / "Propuesto: mover terapia del habla a martes". naBody "A scheduling amendment, nothing else changes. You can agree, ask questions, or request a meeting — the current plan continues meanwhile." / "Una enmienda de horario; nada más cambia." CTA "See the proposed change" / "Ver el cambio propuesto" → `screen: "rec"`.

**superseded** — title "You're viewing an old plan" / "Está viendo un plan antiguo". Sub "Version 2 · replaced on Sep 8, 2026" / "Versión 2 · reemplazado el 8 de sep de 2026". naTitle "This version is kept for your records" / "Esta versión se guarda para su archivo". naBody "It can't be edited and is no longer in effect. The active plan is version 3." / "No se puede editar y ya no está vigente. El plan activo es la versión 3." CTA "Go to the active plan" / "Ir al plan activo" → `screen: "active"`. Also shows the superseded banner (§4b).

**offline** (`21b`) — renders the `noaction` home content + offline banner (§4b). No CTA on the needs-me card. `naGo` for unknown keys falls back to toast "Opens the relevant flow".

---

### 6.2 Screen `goal` — "6 · Goal explanation" (`/family/jordan/goals/reading`)

Column, `padding:var(--pad)`, gap 14px, max-width 760px, centered.
1. Back pill: `← Jordan's plan` (min-height 44px, inline-flex, gap 7px, border `1.5px solid #E4DCD2`, white, radius 999px, padding `0 15px`, 800 / 12.5px / `#5E5750`) → `screen: "noaction"` (`goHome`). *(EN-only string.)*
2. H1: "Reading goal, in plain words" (Fredoka 600 `var(--h1)`). *(EN-only.)*
3. **Goal card** (`data-el="card"`, white, border `1px solid #EFE8DF`, radius `var(--rad)`, padding `var(--cardpad)`, column gap 12px). 6 rows; each: 34×34 icon tile (radius 11px, bg per row, emoji 16px) + text block (key 12px / 800 / `#989084` / uppercase / ls 0.04em; value `var(--body)` / 700 / `#1F1B16` / lh 1.55, margin-top 2px):

| Emoji | Key EN / ES | Value (EN-only in prototype) | Tile bg |
|---|---|---|---|
| 🚦 | "Starting point" / "Punto de partida" | "In September, Jordan read about 62 words a minute — most 4th graders read 90–140." | `#FEF3C7` |
| 🎯 | "The goal" / "La meta" | "By March: 105 words a minute, reading almost every word correctly (96%)." | `#EDE9FE` |
| 📏 | "How it's measured" / "Cómo se mide" | "A short weekly reading check with Mr. Chen — one minute of reading aloud." | `#E0F2FE` |
| 📬 | "How often you'll hear" / "Con qué frecuencia sabrá" | "A progress note every quarter, and you can peek here anytime." | `#D1FAE5` |
| 📊 | "Latest progress" / "Progreso reciente" | "78 words a minute as of 2 days ago — climbing steadily." | `#ECFDF5` |
| 🧭 | "What the team does next" / "Qué hace el equipo" | "Keeps the small-group sessions, is trialing graphic-novel passages (your idea!), and checks the trend monthly." | `#F5F3FF` |

4. **Glossary strip** (`data-el="soft"`): bg `#F6F1EA`, border `1px solid #EDE4D8`, radius 16px, padding `12px 15px`, 13px / 600 / `#5E5750` / lh 1.6: "Words like “words correct per minute” have plain-language explanations — tap any underlined term." — where “words correct per minute” is an inline link-button (borderless, 800, `#6D28D9`, underline, 13px) → toast EN "Glossary: “Words correct per minute — how many words Jordan reads right in one minute of reading aloud.”" / ES "Glosario: palabras correctas por minuto".
5. Button `💬 Ask the team about this goal` (min-height 50px, padding `0 20px`, radius 999px, border `1.5px solid #DDD6FE`, bg `#F5F3FF`, 800 / 14px / `#5B21B6`) → toast EN "Question thread opens, attached to this goal" / ES "Se abre un hilo de preguntas sobre esta meta".

---

### 6.3 Screen `progress` — "7 · Progress explanation" (`/family/jordan/progress`)

Column, gap 14px, max-width 760px. Back pill `← Jordan's plan` → `noaction`. H1 "How reading is going".
1. **Reading card** (`data-el="card"`, white, `#EFE8DF` border, radius `var(--rad)`, padding `var(--cardpad)`, column gap 12px):
   - Narrative (`var(--body)` / 700 / lh 1.65 / `#1F1B16`): "Jordan is reading **faster and more smoothly** than in September — from about 62 words a minute to 78 now. The goal for March is 105. The team believes Jordan is on track, and the line-reading strip is clearly helping." (bold phrase colored `#047857`).
   - **Bar chart** (`role="img"`, aria-label "Reading speed rising from September to now"): flex row, align-end, gap 5px, height 64px. 8 bars from `[38, 42, 41, 48, 52, 58, 61, 68]` (% heights), each `flex:1;max-width:30px;border-radius:5px 5px 0 0;background:#7C3AED;opacity:(0.45 + i*0.07)`, `title="Week {i+1}"`. Trailing caption "week by week" (11.5px / 700 / `#6B6459`, margin-left 8px).
   - Two soft tiles (grid `1fr 1fr`, narrow `1fr`, gap 9px; bg `#FAF7F2`, border `1px solid #F0E9DF`, radius 14px, padding `10px 13px`; kicker 11.5px / 800 / `#989084` / uppercase; body 13px / 700, margin-top 3px):
     - "Where this comes from" → "Short weekly reading checks with Mr. Chen — last one 2 days ago"
     - "Support used" → "Line-reading strip — days with it average 9 words better"
   - Confidence strip (`data-el="soft"`, bg `#ECFDF5`, border `1px solid #A7F3D0`, radius 14px, padding `10px 13px`, 12.5px / 700 / `#065F46`): "Is there enough information? Yes — 12 weekly checks. Enough to trust the trend."
2. **Writing-goal honesty card** (`data-el="card"`, padding `14px 16px`, column gap 8px): kicker "Writing goal — being honest" (12px / 800 / uppercase / ls 0.04em / `#989084`); body (`var(--body)` / 700 / lh 1.6): "We don't have fresh information on the writing goal — the last sample is from 19 days ago. The team has asked for two new writing samples. **No news isn't bad news; it's just not measured yet.**" ; button "Ask about this" (min-height 44px, padding `0 15px`, border `1.5px solid #DDD6FE`, bg `#F5F3FF`, 800 / 12.5px / `#5B21B6`) → same toast as "Ask the team about this goal" (`onAskGoal`).

*(All this screen's fixed copy is EN-only in the prototype.)*

---

### 6.4 Screen `req` — "8 · Request a change" (`/family/jordan/request`) — 3-step wizard

Column, gap 14px, max-width 640px. H1 "Request a change" *(EN-only)*.
**Progress dots** (`aria-label="Step {reqStep+1} of 5"`): 5 segments, row gap 5px; each height 7px, radius 999px; current has `flex:2`, others `flex:1`; colors: before current `#10B981`, current `#7C3AED`, after `#E7DFD4`.

**Step 1** (`reqStep === 0`): prompt "What would you like to discuss?" (`var(--body)` / 700 / `#5E5750`) *(EN-only)*. Topic grid `1fr 1fr` (narrow `1fr`), gap 9px; buttons `aria-pressed`, min-height 64px, row gap 11px, padding `10px 14px`, radius 16px, left-aligned; selected: border `2px solid #7C3AED`, bg `#EDE9FE`; unselected: border `2px solid #E4DCD2`, bg `#FFF`; emoji 20px + label 800 / 13.5px. Topics (single-select, default first):

| Emoji | EN / ES |
|---|---|
| 🎯 | "A goal" / "Una meta" |
| 🛟 | "A support or accommodation" / "Un apoyo" |
| 🧩 | "A service" / "Un servicio" |
| 👤 | "What the plan says about my child" / "Lo que dice el plan" |
| 🗓️ | "A meeting" / "Una reunión" |
| 💭 | "Something else" / "Otra cosa" |

**Step 2** (`reqStep === 1`): prompt "Tell the team what's on your mind — your own words are perfect." ContentEditable card (`aria-label="Your concern — editable"`, `data-el="card"`, white, border `1.5px solid #E4DCD2`, radius 16px, padding `14px 16px`, `var(--body)` / 600 / lh 1.6, min-height 110px), prefilled: "Jordan loves graphic novels at home and reads them for an hour without stopping. Could reading practice at school include them? The current passages feel like a battle." Secondary buttons (min-height 48px, padding `0 16px`, radius 999px, border `1.5px solid #E4DCD2`, white, 800 / 13px / `#5E5750`):
- `🎙️ Add a voice note instead` → toast EN "Recording… speak naturally, the team hears your actual voice" / ES "Grabando…"
- `📎 Attach a photo or file` → toast EN "Attach a photo, report, or doctor's note" / ES "Adjuntar foto o archivo"

**Step 3** (`reqStep >= 2`): review card (`data-el="card"`, white, radius `var(--rad)`, padding `var(--cardpad)`, column gap 9px):
- Kicker "Review your request" (12px / 800 / uppercase / `#989084`)
- "Topic: Goal — reading" (13px / 700; "Topic:" in `#989084`)
- Quoted excerpt (bg `#FAF7F2`, radius 12px, padding `10px 13px`, `var(--body)` / 600 / lh 1.6): "“Jordan loves graphic novels at home… Could reading practice at school include them?”"
- Routing note (12.5px / 600 / `#6B6459`): "Goes to: R. Alvarez (case manager) and the IEP team. You'll see every status change here. Requesting a change never pauses Jordan's current supports."

**Wizard footer** (all steps): optional `← Back` (when `reqStep > 0`; min-height 48px, border `1.5px solid #E4DCD2`, white, 800 / 13.5px / `#5E5750`) and primary CTA (`data-el="cta"`, min-height 52px, padding `0 24px`, gradient `linear-gradient(135deg,#7C3AED,#6D28D9)`, white, Fredoka 600 16px) labeled per step: `Continue` → `Review my request` ("Revisar mi solicitud") → `Send to the team` ("Enviar al equipo"). Send → toast "Request sent ✓ — track it under “Track my request”" ("Solicitud enviada ✓") and navigate to `track` with `reqStep` reset to 0.

---

### 6.5 Screen `track` — "9 · Track change request" (`/family/jordan/requests/14`)

Column, gap 14px, max-width 680px. H1 "Your request — graphic novels in reading" *(EN-only)*.
1. **Timeline card** (`data-el="card"`, white, radius `var(--rad)`, padding `var(--cardpad)`): vertical stepper; each row: dot column (dot 26×26 circle, 12px / 800, centered; connector line `width:3px;min-height:26px` except after last) + text (title 800 / `var(--body)`; sub 12.5px / 600 / `#6B6459` / lh 1.55; row padding-bottom 16px). States: done → dot bg `#A7F3D0` color `#047857`, mark `✓`, connector `#A7F3D0`; now → dot bg `#7C3AED` color `#FFF`, mark = number; todo → dot bg `#EFE8DF` color `#989084`, title color `#8A847C` (others `#1F1B16`), connector `#EFE8DF`.

| Title EN / ES | Sub | state |
|---|---|---|
| "Sent" / "Enviado" | "Aug 20, 7:12 PM — request #14 created" *(EN-only)* | done |
| "Team reviewing" / "El equipo revisa" | "Opened by R. Alvarez Aug 21 · discussed with Mr. Chen" *(EN-only)* | done |
| "Response posted" / "Respuesta publicada" | "Aug 24 — see the response below" *(EN-only)* | now |
| "Resolved" / "Resuelto" | EN "You choose when it's answered — or it can be adopted, not adopted (with an explanation), or withdrawn." / ES "Usted decide cuándo está respondido." | todo |

2. **Response strip** (`data-el="soft"`, bg `#ECFDF5`, border `1.5px solid #A7F3D0`, radius 16px, padding `13px 15px`, 13px / 700 / `#065F46` / lh 1.6): "Response from Mr. Chen: “Great idea — we'll trial graphic-novel passages in two sessions a week and measure the same way. If fluency holds, we'll write it into the plan at the annual review.”"
3. **Actions** (gap 10px, wraps):
- `Reply` (border `1.5px solid #DDD6FE`, bg `#F5F3FF`, `#5B21B6`, min-height 48px, padding `0 18px`) → toast EN "Reply box opens on this request thread" / ES "Se abre el cuadro de respuesta"
- `This answers it — resolve` (border `1.5px solid #A7F3D0`, bg `#ECFDF5`, `#047857`) → toast EN "Marked resolved — thank you! It stays in your history." / ES "Marcado como resuelto"
- `Withdraw request` (border `1.5px solid #E4DCD2`, white, `#8A847C`, padding `0 16px`, 13px) → toast EN "Withdrawn — no hard feelings, you can re-open it anytime" / ES "Retirado"

---

### 6.6 Screen `rec` — "10 · Recommendation decision" (`/family/jordan/recommendations/3`)

Column, gap 14px, max-width 640px. H1 "The team recommends a change" *(EN-only)*.
1. **Card** (`data-el="card"`, white, radius `var(--rad)`, padding `var(--cardpad)`, column gap 11px):
   - Body (`var(--body)` / 700 / lh 1.65): "Add **one more reading session each week** (from 3 to 4), in the same small group. Why: Jordan's reading is climbing, and the team believes one more session gets him to the March goal."
   - Soft tile (bg `#FAF7F2`, border `1px solid #F0E9DF`, radius 14px, padding `10px 13px`, 12.5px / 600 / `#5E5750` / lh 1.6): "What it changes: 30 more minutes of reading help weekly · pulled from independent reading time, not recess or specials. What it doesn't change: everything else stays the same."
   - Note (12.5px / 600 / `#6B6459`): "This is a recommendation — **nothing changes until you decide**. You can also bring it to the Sep 3 meeting."
2. **Actions**:
   - Primary `Sounds good — proceed` (gradient CTA, min-height 52px, padding `0 22px`, Fredoka 600 16px) → toast EN "Your agreement is recorded. The team formalizes it — you'll see it in the amendment for signature." / ES "Su acuerdo quedó registrado"
   - `I have questions first` (purple-tint pill `#F5F3FF` / `#DDD6FE` / `#5B21B6`, min-height 48px) → toast EN "Question thread opens, attached to this recommendation" / ES "Se abre un hilo de preguntas"
   - `Not right now` (white pill / `#E4DCD2` / `#5E5750`, 13px) → toast EN "Noted — the team will bring it to the Sep 3 meeting instead. Nothing changes meanwhile." / ES "Anotado — se hablará en la reunión"
3. Footnote (12px / 600 / `#989084`): "Saying “not right now” is completely okay — the team will follow up at the meeting instead."

---

### 6.7 Screen `meeting` — "11 · Meeting preparation" (`/family/jordan/meetings/next`)

Column, gap 13px, max-width 720px. H1 "Jordan's meeting — get ready" *(EN-only)*.
1. **Logistics card** (`data-el="card"`, white, radius `var(--rad)`, padding `var(--cardpad)`, column gap 10px):
   - Row: 🗓️ (24px) + block: "Thursday, September 3 · 3:30–4:30 PM" (800 / `var(--body)`), "Room 112 at Maple Elementary, or join by video — your choice" (12.5px / 600 / `#6B6459`); right button `🔔 Remind me` (min-height 44px, `0 14px`, `#E4DCD2` border, white, 800 / 12.5px / `#5E5750`) → toast EN "Reminders set: 1 week and 1 day before, by text and email" / ES "Recordatorios configurados".
   - Attendees (12.5px / 700 / `#5E5750`): "Who'll be there: R. Alvarez (case manager) · Mr. Chen (teacher) · Ms. Kim (OT) · K. Osei (speech) · you"
   - Chip row (gap 8px, wraps; min-height 46px, padding `0 15px`, radius 999px, 800 / 12.5px):
     - `🌐 Interpreter — requested ✓` (border `1.5px solid #BAE6FD`, bg `#F0F9FF`, `#0369A1`) → toast EN "Spanish interpreter confirmed for Sep 3" / ES "Intérprete de español confirmado"
     - `♿ Accessibility support` (white / `#E4DCD2` / `#5E5750`) → toast EN "Options: wheelchair access, ASL, sensory-friendly room, phone-only join" / ES "Opciones de accesibilidad"
     - `＋ Bring someone` (white / `#E4DCD2` / `#5E5750`) → toast EN "Add an advocate, family member, or friend — the team is notified" / ES "Agregar acompañante"
2. **Two cards** (grid `1fr 1fr`, narrow `1fr`, gap 12px; each white card, padding `14px 16px`, column gap 8px):
   - **"What we'll talk about"** (kicker 12px / 800 / uppercase / `#989084`); agenda (13px / 700 / lh 1.7): "1 · How Jordan is doing / 2 · The extra reading session idea / 3 · A new calm-down goal / 4 · Your questions / 5 · What happens next" (line-break separated). Button `📄 Read before the meeting (4 items)` (purple-tint pill, min-height 44px) → toast EN "Reading list: draft v3, progress summary, meeting agenda, your rights (all plain-language)" / ES "Lista de lectura".
   - **"Your questions so far"**: existing questions (13px / 700 / lh 1.6): "“How is reading going at school?”" and "“What happens if we disagree?”" (line-break separated). ContentEditable add-box (`aria-label="Add a question"`, border `1.5px dashed #DDD2C4`, radius 12px, padding `9px 12px`, 13px / 600 / `#8A847C`) placeholder text: "Add another question…". Caption (11.5px / 600 / `#989084`): "Your questions go on the meeting agenda — the team prepares answers."

---

### 6.8 Screen `consent` — "12 · Consent" (`/family/jordan/consent`)

Column, gap 13px, max-width 640px.
- H1: EN "Your consent" / ES "Su consentimiento".
- Sub (`var(--body)` / 600 / `#6B6459` / lh 1.6): EN "Take your time. Here's exactly what you'd be agreeing to — in plain words." / ES "Tómese su tiempo. Esto es exactamente lo que aceptaría."
- **Card** (white, radius `var(--rad)`, padding `var(--cardpad)`, column gap 12px):
  - Version row: pill "Version: 3 · dated Sep 3, 2026" (ES "Versión: 3 · 3 sep 2026") — 12px / 800 / `#5B21B6`, bg `#EDE9FE`, radius 999px, padding `4px 12px`; link-button EN "Read the full plan first" / ES "Leer el plan completo" (borderless, 12.5px / 800 / `#6D28D9`, underline, min-height 40px) → toast EN "Full plan opens in reading mode — consent waits for you" / ES "El plan se abre en modo lectura".
  - 4 rows (32×32 icon tile radius 10px + key 12px / 800 uppercase `#989084` + value `var(--body)` / 700 / lh 1.55):

| Emoji | Key EN / ES | Value EN | Value ES | Tile bg |
|---|---|---|---|---|
| 📋 | "You're consenting to" / "Usted consiente a" | "Starting the services in version 3: reading intervention 4×30 min weekly, speech 2×30, monthly OT consult." | "Iniciar los servicios de la versión 3: lectura 4×30 min, habla 2×30, consulta de TO mensual." | `#EDE9FE` |
| 💡 | "What consent means" / "Qué significa" | "You agree these services can begin. It is not a forever decision — you can withdraw consent later, in writing, at any time." | "Acepta que estos servicios comiencen. Puede retirar el consentimiento por escrito en cualquier momento." | `#E0F2FE` |
| 🙋 | "If you're unsure" / "Si tiene dudas" | "Ask questions first — consent can wait. Declining doesn't end anything: current supports continue and the team follows up." | "Haga preguntas primero: el consentimiento puede esperar." | `#FEF3C7` |
| 🔁 | "Changed your mind later?" / "¿Cambió de opinión?" | "Tell the team or use “Request a change.” Withdrawing consent stops new services going forward; it isn't held against you or Jordan." | "Avise al equipo o use “Solicitar un cambio.”" | `#D1FAE5` |

- **Actions**:
  - Primary `I give consent` / `Doy mi consentimiento` (gradient CTA, min-height 54px, padding `0 24px`, Fredoka 600 16.5px) → toast EN "Consent recorded for version 3 ✓ — signature comes next when the team's lines are ready" / ES "Consentimiento registrado ✓" (no navigation).
  - `I decline for now` / `Declino por ahora` (white pill, `#E4DCD2` border, min-height 50px, 800 / 14px / `#5E5750`) → `screen: "decline"`.
  - `Ask a question first` / `Preguntar primero` (purple-tint pill `#F5F3FF`/`#DDD6FE`/`#5B21B6`, min-height 50px) → `onAskQ` toast (case-manager thread).
- Footnote (12.5px / 600 / `#6B6459` / lh 1.6): EN "Consent is recorded with the exact version and time. Signature is a separate, later step — this button does not sign anything." / ES "El consentimiento se registra con la versión exacta y la hora. La firma es un paso separado."

---

### 6.9 Screen `decline` — "13 · Decline consent" (`/family/jordan/consent/decline`)

Column, gap 13px, max-width 620px. H1 "Declining consent" *(EN-only)*. Sub: "That is your right, and it doesn't close any doors. Help the team understand, if you'd like (optional):" *(EN-only)*.
- **Reason options** (column, gap 8px; single-select `declinePick`, default none; `aria-pressed`; min-height 56px, padding `10px 16px`, radius 16px, left-aligned, 700 / 14px; selected: border `2px solid #5E5750`, bg `#F6F1EA`; unselected: border `2px solid #E4DCD2`, bg `#FFF`):
  1. EN "I want to discuss it at the meeting first" / ES "Quiero hablarlo primero en la reunión"
  2. EN "I disagree with part of the plan" / ES "No estoy de acuerdo con parte del plan"
  3. EN "I need more information" / ES "Necesito más información"
  4. EN "I'd rather not say" / ES "Prefiero no decir"
- **What-happens-next tile** (`data-el="soft"`, bg `#FAF7F2`, border `1px solid #F0E9DF`, radius 16px, padding `13px 15px`, 13px / 600 / `#5E5750` / lh 1.65): "**What happens next:** Jordan's current supports continue unchanged. The team will reach out to talk — usually within 3 school days. You can request a meeting, propose changes, or give consent later at any time."
- **Actions**:
  - Primary `Decline for now` (min-height 52px, padding `0 22px`, radius 999px, bg `#5E5750`, white, 800 / 15px — deliberately neutral, not purple) → toast EN "Recorded. Current supports continue. R. Alvarez will reach out within 3 school days." / ES "Registrado. Los apoyos actuales continúan."
  - `← Back to consent` (white pill, min-height 48px, 800 / 13.5px / `#5E5750`) → `screen: "consent"`.

---

### 6.10 Screen `sign` — "14 · Signature" (`/family/jordan/signature`)

Column, gap 13px, max-width 620px. H1 "Your signature" *(EN-only)*. Sub: "This signs **version 3, dated Sep 3, 2026** — exactly the document you reviewed. Signing is separate from consent (you gave consent on Sep 3)." *(EN-only)*.
- **Card** (white, radius `var(--rad)`, padding `var(--cardpad)`, column gap 12px):
  - 3 affirmation checkboxes (`aria-pressed`; row gap 11px, borderless, padding `4px 0`, min-height 48px; box 28×28 radius 9px, border `2px solid #7C3AED` + bg `#7C3AED` + white `✓` when checked, else border `#D6CCBE` + bg `#FFF`; label 13.5px / 700 / lh 1.5 left-aligned):
    1. EN "I have read version 3 (or had it read to me)" / ES "He leído la versión 3 (o me la leyeron)"
    2. EN "My questions have been answered, or I know how to ask them" / ES "Mis preguntas fueron respondidas o sé cómo hacerlas"
    3. EN "I understand signing records my participation in this decision" / ES "Entiendo que firmar registra mi participación en esta decisión"
  - Signature block (top border `1.5px dashed #E4DCD2`, padding-top 12px, column gap 7px): kicker "Your line only" (12px / 800 / `#989084` / uppercase); signature line — Fredoka 26px italic `#1F1B16`, `border-bottom:2px solid #1F1B16`, padding-bottom 4px; shows `Tanya Mills` only after signing (empty until then); caption (12.5px / 600 / `#6B6459`): "Tanya Mills — parent/guardian · date fills automatically when you sign".
- **CTA** `Sign as Tanya Mills` (self-start, min-height 54px, padding `0 26px`, radius 999px, Fredoka 600 16.5px, white text): enabled (all 3 checked) bg `linear-gradient(135deg,#7C3AED,#6D28D9)`; disabled bg `#CBD5E1`, `cursor:not-allowed`, `disabled` attr. Click while incomplete → toast "Please check the three statements first — or ask us anything" (ES "Marque las tres declaraciones primero"). Click when complete → `signed: true`, navigate `confirm`.
- Footnote (12.5px / 600 / `#989084`): "You'll get your copy immediately — on screen, as an accessible PDF, and on paper from the school if you prefer."

---

### 6.11 Screen `confirm` — "15 · Confirmation" (`/family/jordan/signature/done`)

Full-height centered. **Card** (`data-el="card"`, white, border `1.5px solid #A7F3D0`, radius `var(--rad)`, padding `30px 26px`, column, centered text, gap 12px, max-width 460px):
- Check badge: 64×64 circle, bg `#ECFDF5`, glyph `✓` 30px (aria-hidden).
- H1 "Signed and recorded" — Fredoka 600 **24px** (fixed, not var), color `#047857`. *(EN-only.)*
- Body (`var(--body)` / 600 / `#5E5750` / lh 1.65): "You signed version 3 on **Sep 3, 2026 at 4:41 PM**. When the remaining team signatures are in, the plan becomes active and you'll get a note here and by email."
- Buttons: `⬇️ Download my copy` (solid `#7C3AED`, white, min-height 50px, padding `0 20px`, 800 / 14px) → download toast (`onDownload`, §6.1); `Back to Jordan's plan` (white pill, min-height 48px, 800 / 13.5px / `#5E5750`) → `screen: "active"`.

---

### 6.12 Screen `docs` — "19 · Documents & history" (`/family/jordan/documents`)

Column, gap 13px, max-width 680px. H1 "Documents & history" *(EN-only)*.
Rows (column gap 9px); each `data-el="card"`: white, border `1px solid #EFE8DF`, radius 16px, padding `12px 15px`, row, gap 12px, wraps: emoji 21px + text (title 800 / 13.5px; sub 12px / 600 / `#6B6459`) + optional tag pill (`tagP`: 11px / 800 / nowrap / radius 999px / padding `3px 10px` / 1px border) + action button (min-height 44px, padding `0 14px`, white pill, 800 / 12.5px / `#5E5750`).

| Emoji | Title | Sub EN / ES | Tag (colors) | Action | Behavior |
|---|---|---|---|---|---|
| 📗 | "IEP — version 3" | "Signed Sep 3, 2026 · in effect" / "Firmado 3 sep 2026 · vigente" | "Active" / "Activo" (`#047857` on `#ECFDF5`, border `#A7F3D0`) | "Download" / "Descargar" | toast EN "Accessible PDF downloads — also available large-print and translated" |
| 📘 | "IEP — version 2" | "Mar 2026 – Sep 2026" / "mar 2026 – sep 2026" | "Replaced" / "Reemplazado" (`#5E5750` on `#F6F1EA`, border `#E4DCD2`) | "View" / "Ver" | → `screen: "superseded"` |
| 📄 | EN "Notice about proposed changes (PWN)" / ES "Aviso de cambios propuestos" | "Sent Aug 12 — explains the evaluation change" / "Enviado 12 ago" | "Delivered" / "Entregado" (`#0E7490` on `#ECFEFF`, border `#A5F3FC`) | "Read" / "Leer" | toast EN "Plain-language notice opens: what's proposed, why, your options" |
| 🗒️ | EN "Meeting notes — Mar 12 annual review" / ES "Notas de la reunión" | "Decisions and follow-ups from the team meeting" / "Decisiones y seguimientos" | none (`display:none`) | "Read" / "Leer" | toast EN "Notes open — decisions, owners, and your questions answered" |
| ✍️ | EN "Signature record — version 3" / ES "Registro de firmas" | "Who signed and when (your line + team lines)" / "Quién firmó y cuándo" | none | "View" / "Ver" | toast EN "Signature record: 5 of 5 collected, timestamped" |

Footer (12.5px / 600 / `#6B6459`): "Every document is available as an accessible PDF and in large print. Ask the office for translated paper copies." *(EN-only.)*

---

### 6.13 Screen `student` — "20 · Student participation" (`/student/noah/plan`)

Top bar swaps the Jordan chip for pill `Student view — Noah` (§4a). Column, gap 13px, max-width 720px. **All copy on this screen is EN-only.**
1. **Header**: Noah avatar (`noahAv`, 52×52) + H1 "My plan — Noah" + sub "Grade 10 · this is YOUR meeting too" (12.5px / 700 / `#6B6459`).
2. **Four cards** (grid `1fr 1fr`, narrow `1fr`, gap 12px; white card, radius `var(--rad)`, padding `14px 16px`, column gap 7px; header row: emoji 18px + kicker 12px / 800 / uppercase / `#989084`; body 13.5px / 700 / lh 1.65):

| Emoji | Title | Body |
|---|---|---|
| 💪 | "My strengths" | "Great memory for steps and recipes · calm with younger kids · honest self-advocate · strong with hands-on work." |
| 🎯 | "My goals" | "Read technical instructions independently · manage weekly assignments with a planner I actually use · speak up in group work once per class." |
| 🛟 | "What helps me learn" | "Morning test slots · written instructions I can re-read · a quiet corner option · extra time when reading is heavy." |
| 🧭 | "My transition plan" | "Explore culinary arts at the tech center (visit Oct 14) · part-time job support spring semester · driver's-ed accommodation plan." |

3. **"My voice" card** (`data-el="card"`, white, border `1.5px solid #A5F3FC`, radius `var(--rad)`, padding `14px 16px`, column gap 9px):
   - Kicker "My voice — what I want the team to know" (12px / 800 / uppercase / `#0E7490`).
   - ContentEditable box (`aria-label="Your message to the team"`, border `1.5px dashed #A5F3FC`, radius 12px, padding `10px 13px`, 14px / 600 / lh 1.6 / `#1F1B16`), prefilled: "I want to try the culinary program at the tech center next year. Tests stress me out way less when I can take them in the morning."
   - Buttons: `Send to my team` (min-height 48px, padding `0 18px`, no border, bg `#0891B2`, white, 800 / 13.5px) → toast "Sent to your team ✓ — it goes on the meeting agenda under 'Student voice'"; `🎙️ Record it instead` (border `1.5px solid #A5F3FC`, bg `#ECFEFF`, `#0E7490`, 800 / 13px) → toast "Recording — your team hears it in your own voice".
   - Privacy caption (11.5px / 600 / `#989084`): "You see your plan in your words. Team working notes stay private to the team — and their decisions always show here."

---

### 6.14 Screen `loading` — "21a · Loading" (`/family/jordan`)

Column, `padding:var(--pad)`, gap 14px, max-width 860px, centered. Skeleton blocks with class `.skel` (shimmer, 1.4s linear infinite):
- 30px tall × 55% wide, radius 10px (title)
- 88px tall, radius `var(--rad)` (journey card)
- 130px tall, radius `var(--rad)` ×2 (cards)
- Text `role="status"` (13px / 700 / `#6B6459`, centered): "Loading Jordan's plan…" *(EN-only.)*

### 6.15 Screen `offline` — "21b · Offline" (`/family/jordan`)

Renders the `noaction` home (§6.1) with the amber offline banner (§4b). Everything remains readable/navigable; the banner explains that asking questions and signing need a connection (informational only in the prototype — no controls are actually disabled).

### 6.16 Screen `error` — "21c · Error" (`/family/jordan`)

Full-height centered. **Card** (`data-el="card"`, white, border `1px solid #EFE8DF`, radius `var(--rad)`, padding `30px 26px`, column, centered, gap 12px, max-width 430px). *(All EN-only.)*
- Illustration `cloud-coach.png` (70px, opacity 0.9, alt "").
- H2 "We couldn't load the plan" (Fredoka 600, `var(--h2)`).
- Body (`var(--body)` / 600 / `#6B6459` / lh 1.6): "Something went wrong on our side — not yours. Jordan's plan is safe. Please try again in a moment."
- Buttons: `Try again` (`data-el="cta"`, solid `#7C3AED`, white, min-height 48px, padding `0 20px`, 800 / 14px) → `screen: "noaction"`; `Contact the team` (white pill, min-height 48px, 800 / 13.5px / `#5E5750`) → `onAskQ` toast.
- Footnote (12px / 600 / `#989084`): "If this keeps happening, the school office can print your copy."

---

## 7. Register differences (parent vs. student) — in lieu of support profiles / age bands

There are no Standard/Supported/Low-Verbal/Non-Verbal/Pre-Symbolic profiles and no age-band selector in this prototype. The register split it encodes:
- **Parent/guardian register** (Tanya Mills; child Jordan, Grade 4): second-person "you/your", named greetings ("Good morning, Tanya"), rights-forward reassurance ("nothing happens without you", "No deadline pressure from us", "Requesting a change never pauses Jordan's current supports"), plain-language translations of legal terms (PWN, `DRAFT_TEAM_REVIEW`), consent/signature explicitly separated.
- **Student register** (Noah, Grade 10, route `/student/noah/plan`): first-person framing ("My plan", "My strengths", "My voice"), empowerment copy ("this is YOUR meeting too"), cyan accent system (`#0E7490`/`#0891B2`/`#A5F3FC`/`#ECFEFF`) instead of purple for identity elements, transition-planning content, and an explicit privacy boundary statement (team working notes stay private; decisions always visible).
- The app bar chip switches identity accordingly (`Jordan · Grade 4` chip ↔ `Student view — Noah` pill).

## 8. Responsive behavior

Driven entirely by `narrow = device.width < 700` (Phone 390 only) plus device `kind`:

| Token / region | Wide (web/tab) | Narrow (Phone 390) |
|---|---|---|
| `--pad` (page padding) | 26px | 16px |
| `--cardpad` | 20px | 16px |
| `--rad` | 22px | 22px (unchanged) |
| `--gap` (home) | 18px | 18px (unchanged) |
| Journey grid `jCols` | `repeat(4,1fr)` | `1fr 1fr` (2×2) |
| Two-up grids `twoCol` (home info cards, progress source tiles, request topics, meeting cards, student cards) | `1fr 1fr` | `1fr` (stacked) |
| Plan-section grid `planCols` | `1fr 1fr` | `1fr` |
| Frame chrome | web: browser bar w/ URL pill; tab: none | phone status bar (9:41), frame radius 34px |
| Everything else | Content max-widths (860/760/720/680/640/620/460/430px) center within the frame; rows use `flex-wrap:wrap` so buttons wrap naturally at narrow widths | same |

Type scale (`bt = big ? 1.22 : 1`):
| Var | Normal | Large text |
|---|---|---|
| `--h1` | 26px | 32px |
| `--h2` | 21px | 26px |
| `--h3` | 18px | 22px |
| `--body` | 14.5px | 17.7px |

(Only these four vars scale; fixed px sizes—12/12.5/13/13.5px labels, buttons—do not scale in the prototype.)

## 9. Localization notes (Español coverage)

`T(en, es)` is applied to: all home-variant titles/subs/naTitle/naBody/CTAs/note, journey names/subs, banner texts, plan-section labels, goal-row **keys** (not values), request topic labels, request Next labels (steps 2–3), track step **titles** (and the last sub), consent title/sub/version strings/rows/buttons/footnote, decline option labels, sign affirmations + guard toast, doc titles/subs/tags/actions, top-bar Listen label + langLabel, home kickers/buttons, and most toasts (ES versions are frequently abbreviated — see per-screen tables).

**EN-only (not translated in prototype — flag for real i18n):** goal-row values; goal/progress/req/track/rec/meeting/decline/sign/confirm/docs-footer/student/loading/error H1s and fixed body copy; back-pill "← Jordan's plan"; step prompts; prefilled contentEditable texts; agenda and attendee lines; response quote; signature captions; confirmation body; "Student view — Noah"; "Jordan · Grade 4"; student-screen toasts; `Continue` label; skeleton status line.

## 10. Navigation graph (state transitions)

- Rail: any screen ↔ any screen (with `req`→reset step, `sign`→reset affirmations).
- In-app `set({screen})` transitions: home→`goal` (reviewneeded CTA; Goals tile), home→`progress` (progress card/tile), home→`meeting` (meeting card/tile), home→`docs` (tile), home→`req` (Request a change), `amendment` CTA→`rec`, `superseded` CTA/banner→`active`, goal/progress back→`noaction`, req send→`track`, consent decline→`decline`, decline back→`consent`, sign success→`confirm`, confirm back→`active`, docs "IEP — version 2 · View"→`superseded`, error "Try again"→`noaction`.
- Everything else is toast-only (stub) — see toasts in each screen section. Deep-link-style routes are listed in §6's registry table; the fake browser prints them as `aivo.app{route}`.

## 11. Accessibility inventory

- All interactive elements: min-height ≥ 40px (most 44–56px); `data-hit="1"` marks them for the 48px-target QA overlay.
- `button:focus-visible`: 3px solid `#7C3AED` outline, offset 2px.
- `aria-pressed` on toggles (big text, topic select, decline options, affirmations); `aria-label` on read-aloud, editable areas, step dots ("Step N of 5"), journey card ("Where things are"), needs-me card ("What needs me"), bar chart (`role="img"`, "Reading speed rising from September to now"); `role="status"` on banner, toast, loading text.
- Decorative elements aria-hidden (emoji, dots, traffic lights, avatars).
- Read-aloud (Web Speech), language toggle, large text, and high contrast are first-class top-bar/rail controls.
