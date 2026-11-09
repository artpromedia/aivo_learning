# W1 — Learner Home & Tutor Discovery — Implementation Spec

Source prototype: `/home/user/AIVO-LEARNING-ENTERPRISE-READY/design_handoff_aivo_redesign/W1 Learner Home & Tutor Discovery.dc.html` (680 lines; single-file `.dc.html` with control rail + inline JS `Component extends DCLogic`). All copy below is verbatim; ES strings come from the `T(en, es)` helper (used only when `lang === "es"`).

---

## 1. Prototype shell & control rail

### 1.1 Page/head
- Loads `./support.js`, design-system files `_ds/aivo-learning-design-system-ef9c60ee-de58-41ce-9a36-c83b828bd0aa/colors_and_type.css`, `.../styles.css`, `.../_ds_bundle.js`.
- Google Fonts: `Fredoka` (400;500;600;700), `Nunito` (400;600;700;800), `Inter` (400;500;600;700).
- Global CSS (in `<helmet><style>`):
  - `@keyframes shimmer { 0% background-position:-400px 0; 100% background-position:400px 0 }`
  - `body { margin:0; background:#EEF1F6; font-family:'Nunito',system-ui,sans-serif; color:#1F1B16 }`
  - `a { color:#6D28D9 }` / `a:hover { color:#5B21B6 }`
  - `button:focus-visible { outline:3px solid #7C3AED; outline-offset:2px }`
  - Reduced motion: `[data-rm="1"] * { animation:none !important; transition:none !important }`
  - High contrast: `[data-hc="1"] [data-el="card"] { border:2px solid #1F1B16 !important; box-shadow:none !important; background:#FFFFFF !important }`; same for `[data-el="soft"]`; `[data-hc="1"] [data-el="cta"] { background:#4C1D95 !important; box-shadow:none !important; text-decoration:underline }`
  - Hit-target QA: `[data-ht="1"] [data-hit="1"] { outline:2px dashed #E11D48 !important; outline-offset:2px }`
  - `.skel { background:linear-gradient(90deg,#EFEAE4 25%,#F8F4EF 50%,#EFEAE4 75%); background-size:400px 100%; animation:shimmer 1.4s infinite linear }`
- Shell layout: `display:flex; height:100vh; overflow:hidden; font-family:'Inter',system-ui,sans-serif`.

### 1.2 Component state (defaults)
```js
state = { screen:"home", dev:"web1440", lv:"std", age:"g35", allOpen:false,
          lock:"idle", lang:"en", hc:false, rm:false, ht:false, toast:"", canvasW:1100 }
```
- `componentDidMount` measures `main.clientWidth - 60` into `canvasW` on mount + window resize (used for scale-to-fit).
- `say(t)` shows toast for **3400 ms** then clears.
- Preview canvas default (`data-props`): `{"$preview": {"width":1500, "height":940}}`.

### 1.3 Left rail (aside, 264px, bg `#FFFFFF`, border-right `1px solid #E2E8F0`)
- Header: logo `apps/web/public/assets/aivo-logo-purple.png` (alt "AIVO Learning", height 24px) + caption **"W1 — Learner home & tutor discovery"** (12px/600, `#64748B`).
- Group headings: 10.5px/700, letter-spacing 0.08em, uppercase, `#94A3B8`.
- Screen items: full-width buttons, 13px, radius 9px, padding 7px 10px; active = bg `#EDE9FE`, color `#5B21B6`, weight 700; inactive = transparent, `#334155`, weight 500; hover `background:#F5F3FF`.
- Chips (device/profile/age/QA): 12px/700, radius 999px, padding 6px 11px; active = border `1.5px solid #7C3AED`, bg `#EDE9FE`, color `#5B21B6`; inactive = border `#E2E8F0`, bg `#FFFFFF`, color `#475569`.
- Rail footer: **"Sample learner data for review. Spec & handoff ship in the W1 companion doc."** (11px, `#94A3B8`).

#### Rail group "Learner home" (exact labels → state patch)
| Label | Patch |
|---|---|
| `1 · Resume state` | `{ screen:"home" }` |
| `2 · No current lesson` | `{ screen:"homeEmpty" }` |
| `3 · Open homework` | `{ screen:"homeHw" }` |
| `4 · Offline` | `{ screen:"homeOffline" }` |
| `11 · Pre-Symbolic home` | `{ screen:"home", lv:"presym" }` |
| `12 · High-school home` | `{ screen:"home", lv:"std", age:"g912" }` |

#### Rail group "Tutor discovery"
| Label | Patch |
|---|---|
| `5 · Personalized` | `{ screen:"disc", allOpen:false }` |
| `6 · All tutors` | `{ screen:"discAll" }` |
| `Loading skeleton` | `{ screen:"discLoading" }` |
| `10 · Registry unavailable` | `{ screen:"discEmpty" }` |

#### Rail group "Detail & recovery"
| Label | Patch |
|---|---|
| `7 · Tutor preview` | `{ screen:"preview" }` |
| `8 · Locked tutor` | `{ screen:"locked", lock:"idle" }` |
| `9 · Parent request sent` | `{ screen:"locked", lock:"sent" }` |

Active-state logic (`_active(key)`): key `"presym"` → active when `lv==="presym" && screen==="home"`; key `"hs"` → active when `age==="g912" && screen==="home" && lv==="std"`; otherwise `screen===key && lv!=="presym"`. (Quirk: "1 · Resume state" also highlights while "12 · High-school home" is active, since it only checks screen+lv.)

#### "Device" chips (`DEV` map; rail label = `label.replace("Tablet ","Tab ")`)
| Chip label | key | w×h | kind |
|---|---|---|---|
| `Web 1440` | `web1440` | 1440×900 | web |
| `Web 1280` | `web1280` | 1280×800 | web |
| `Tab landscape` | `tabL` | 1194×834 | tab |
| `Tab portrait` | `tabP` | 834×1100 | tab |
| `Phone 390` | `ph390` | 390×844 | ph |
| `Phone 360` | `ph360` | 360×800 | ph |

#### "Support profile" chips (`LVS`)
`Standard` (`std`), `Supported` (`supported`), `Low Verbal` (`lowverbal`), `Non-Verbal` (`nonverbal`), `Pre-Symbolic` (`presym`).

#### "Age band" chips (`AGES`)
`Pre-K–2` (`prek2`), `3–5` (`g35`), `6–8` (`g68`), `9–12` (`g912`).

#### "Accessibility QA" chips
- `Español` → toggles `lang` between `"en"`/`"es"`. (Prototype bug: styled `chip(es)` with no active arg, so this chip never shows the active/selected style.)
- `High contrast` → toggles `hc` (sets `data-hc="1"` on screen wrapper).
- `Reduced motion` → toggles `rm` (`data-rm="1"`).
- `48px hit targets` → toggles `ht` (`data-ht="1"`, dashed red outline on every `data-hit="1"` control).

### 1.4 Meta row above canvas (main area, bg `#EEF1F6`)
Row (12.5px, `#64748B`): **{screenLabel}** (700, `#334155`) `·` **{devLabel}** (`"Web 1440 · 1440×900"` pattern) `·` **{lvLabel}** (`"Standard profile"` etc.) `·` **{ageLabel}** (`"Grades 3–5"` etc. = `"Grades " + age chip label`), and right-aligned monospace route pill (11px, bg `#FFFFFF`, border `#E2E8F0`, radius 999, padding 4px 10px, `#475569`) showing `{routeLine}`.

---

## 2. Screens map, labels & routes (`SCREENS`)

| `screen` key | screenLabel | route (`routeLine`) |
|---|---|---|
| `home` | `Home — resume state` | `/learner/home` |
| `homeEmpty` | `Home — no current lesson` | `/learner/home` |
| `homeHw` | `Home — open homework` | `/learner/home` |
| `homeOffline` | `Home — offline` | `/learner/home` |
| `disc` | `Tutor discovery — personalized` | `/learner/tutors` |
| `discAll` | `Tutor discovery — all tutors` | `/learner/tutors?all=1` |
| `discLoading` | `Tutor discovery — loading` | `/learner/tutors` |
| `discEmpty` | `Tutor registry unavailable` | `/learner/tutors` |
| `preview` | `Tutor preview — Nova` | `/learner/tutors/nova` |
| `locked` | `Locked tutor — Cadence` | `/learner/tutors/cadence` |

Override: when `lv==="presym"` and screen is a home screen, screenLabel becomes **"Home — Pre-Symbolic"**.

Derived flags: `isHome = screen.startsWith("home")`; `isPresym = presym && isHome`; `isHomeLike = isHome && !presym`; `isDisc = screen.startsWith("disc")`; `sHomework = screen==="homeHw"`; `sOffline = screen==="homeOffline"`; `sEmptyLesson = screen==="homeEmpty"`; `discLoading = screen==="discLoading"`; `discEmpty = screen==="discEmpty"`; `discBody = isDisc && !discLoading && !discEmpty`.

Cross-file navigation targets (prototype `location.href`, i.e. other workflow files):
- `W2 Tutor Workspaces.dc.html` — from mission CTA (`onMissionGo`), preview "Start with Nova" (`onPreviewStart`), locked-sent "Back to Nova".
- `W3 Homework Helper.dc.html` — from homework card buttons (`onHwOpen`, `onHwNew`) and nav "Homework".

---

## 3. Device frame & responsive rules

- `narrow = deviceWidth < 700` → true only for `ph390`, `ph360`.
- Scale-to-fit: `scale = min(1, canvasW / deviceW)`; outer div sized `deviceW*scale × deviceH*scale`; inner div fixed `deviceW × deviceH` with `transform:scale(scale); transform-origin:top left`.
- Inner frame: bg `#FAF7F4`, radius **34px on phone / 14px otherwise**, `box-shadow:0 24px 60px rgba(26,26,46,0.16)`, border `1px solid #E2E8F0`, `overflow:hidden`, column flex.
- Web-kind frames get a **browser chrome bar**: height 40px, bg `#FFFFFF`, border-bottom `1px solid #EDE7DF`; traffic dots 10px in `#FCA5A5` / `#FDE68A` / `#86EFAC`; centered URL pill (max-width 430px, bg `#F5F2EE`, radius 999, 11.5px monospace, `#8A847C`) reading `aivo.app{routeLine}` (e.g. `aivo.app/learner/home`).
- Phone-kind frames get an **iOS-style status bar**: height 26px, bg `#FAF7F4`, 11px/700 `#5E5750`, left `9:41`, right `𝗹𝗹𝗹 ▮` (aria-hidden).
- Tablet frames get neither bar.
- Nav placement:
  - `showSideNav = (kind is web OR dev==="tabL") && lv!=="presym" && lv!=="nonverbal"` → left rail nav (88px).
  - `showBottomNav = !showSideNav && lv!=="presym" && lv!=="nonverbal"` → sticky bottom tab bar (so tabP + phones).
  - **Pre-Symbolic and Non-Verbal profiles show no app nav at all** (neither side nor bottom).
- Grid columns:
  - `recCols` (recommendation / made-for-you / loading skeleton grids): `1fr` when narrow, else `repeat(max(recCount,2),1fr)` → 3 cols for Standard, 2 for Supported/Low Verbal (and 2 for the fallback case).
  - `tutCols` (all-tutors grid): narrow → `1fr`; deviceW < 1100 (i.e. `tabP` 834) → `1fr 1fr`; else (`web1440`, `web1280`, `tabL`) → `1fr 1fr 1fr`.
  - `prevCols` (preview "What we can do together"): narrow → `1fr`, else `1fr 1fr 1fr`.
- Content paddings: `--pad` = 16px narrow / 26px else; `--cardpad` = 16px narrow / 22px else; h1/h2 sizes drop 3px/2px when narrow (see §4).
- Content column max-widths: home 920px; discovery 980px; preview 760px; locked 640px; all centered `margin:0 auto`, bottom padding 90px.

---

## 4. Register CSS variables (set on the screen wrapper, driven by age/profile/device)

`screenVars` = `flex:1;min-height:0;display:flex;background:#FAF7F4;position:relative;overflow:hidden;` plus:

| Var | Value rule |
|---|---|
| `--rad` | `g912` → `16px`; `prek2` → `28px`; else `22px` |
| `--pad` | narrow `16px` else `26px` |
| `--gap` | `supported` or `lowverbal` → `20px`; else `16px` |
| `--h1` | prek2 30 / g912 22 / else 26; **−3px when narrow** (px) |
| `--h2` | prek2 26 / g912 20 / else 23; **−2px when narrow** (px) |
| `--h3` | prek2 `19px` else `16.5px` |
| `--sub` | supported `15px` else `13.5px` |
| `--avsz` (kid avatar) | prek2 `62px` else `50px` |
| `--tutsz` (mission tutor avatar) | prek2 `84px` / narrow `62px` / else `72px` |
| `--ctah` (primary CTA min-height) | prek2, supported, or lowverbal → `64px`; else `56px` |
| `--ctafs` (primary CTA font-size) | prek2 `21px` else `17.5px` |
| `--cardpad` | narrow `16px` else `22px` |
| `--tut` | `#7C3AED` (Nova accent) |
| `--tutbg` | `#EDE9FE` |

Screen wrapper also carries `data-el="screen"`, `data-screen-label="{screenLabel}"`, `data-rm`/`data-hc`/`data-ht` = `"1"`/`"0"` per QA toggles.

Typography families in canvas: display headings = `'Fredoka',sans-serif` weight 600; body/labels = Nunito (inherited from body), weights 600–800 as listed per element.

---

## 5. Data model

### 5.1 Learners (`KIDS`, keyed by age band)
| age key | Name | Avatar asset |
|---|---|---|
| `prek2` | Ava | `apps/web/public/assets/avatar-ava.png` |
| `g35` | Jay | `apps/web/public/assets/avatar-jay.png` |
| `g68` | Maya | `apps/web/public/assets/avatar-maya.png` |
| `g912` | Noah | `apps/web/public/assets/avatar-noah.png` |

Kid avatar style: circle `var(--avsz)`, border `2.5px solid #FFFFFF`, shadow `0 2px 8px rgba(31,27,22,0.12)`, bg `#EDE9FE` + avatar image `center/cover`.

### 5.2 Tutor registry (`TUT`: name, subject, accent color, tint bg, promise line — all verbatim)
| key | Name | Subject | Accent | Tint | Promise |
|---|---|---|---|---|---|
| `nova` | Nova | Mathematics | `#7C3AED` | `#EDE9FE` | `Let's make numbers make sense.` |
| `sage` | Sage | Reading & Writing | `#10B981` | `#D1FAE5` | `Stories and words, together.` |
| `spark` | Spark | Science | `#F59E0B` | `#FEF3C7` | `Wonder, test, discover.` |
| `chrono` | Chrono | Social Studies | `#6366F1` | `#E0E7FF` | `Travel through time with me.` |
| `pixel` | Pixel | Coding | `#06B6D4` | `#CFFAFE` | `Build things that think.` |
| `echo` | Echo | Speech | `#EC4899` | `#FCE7F3` | `Find your voice.` |
| `harmony` | Harmony | Social-Emotional | `#8B5CF6` | `#EDE9FE` | `Big feelings are okay here.` |
| `atlas` | Atlas | Geography & Cultures | `#14B8A6` | `#CCFBF1` | `Explore our world.` |
| `cadence` | Cadence | Music & Rhythm | `#D946EF` | `#FAE8FF` | `Feel the beat.` |
| `vigor` | Vigor | PE & Health | `#22C55E` | `#DCFCE7` | `Move and feel strong.` |
| `lingua` | Lingua | World Languages | `#0EA5E9` | `#E0F2FE` | `Say hello in new ways.` |
| `forge` | Forge | Engineering | `#EF4444` | `#FEE2E2` | `Design it, build it, fix it.` |
| `compass` | Compass | Life Skills | `#F97316` | `#FFEDD5` | `Plan it out, step by step.` |
| `muse` | Muse | Art | `#A855F7` | `#F3E8FF` | `Make something only you can make.` |

Avatar path helper: `packages/brand/assets/tutors/{key}.png`. Tutor avatar tiles: square, `border-radius:24%`, tint bg + image `center/cover`.

Status sets: `LOCKED = {cadence, lingua, muse}`; `UNAVAIL = {echo}`; `RECOM = {nova, sage}`; `RECENT = {nova, sage, harmony}`.

---

## 6. App navigation (shared chrome inside frame)

`NAV` items (id, emoji, EN label / ES label): `home` 🏠 `Home`/`Inicio`; `learn` 🧭 `Learn`/`Aprender`; `hw` 📝 `Homework`/`Tarea`; `rew` ⭐ `Rewards`/`Premios`.
- Active item (`cur`): `"home"` on home screens, `"learn"` on everything else (discovery, preview, locked). Active style: bg `#EDE9FE`, color `#5B21B6`; inactive: transparent, `#6B6459`; `aria-current="page"` when active.
- Actions: Home → `{screen:"home"}`; Learn → `{screen:"disc"}`; Homework → `location.href = "W3 Homework Helper.dc.html"`; Rewards → toast **"Rewards live in your journey strip on Home"** / ES **"Los premios viven en tu camino, en Inicio"**.

Side nav (`showSideNav`): `<nav aria-label="Learner navigation">`, width 88px, bg `#FFFFFF`, border-right `1px solid #EDE7DF`, padding 12px 8px, gap 6px. Optional mascot at top: `apps/web/public/assets/cloud-coach.png` (42px) shown when `showMascot = age is prek2 or g35`. Items 64×min-60px, radius 16px, emoji 19px + label 10.5px/700. Bottom pinned **Calm** button: 56×56, radius 18, border `1.5px solid #BFE3E8`, bg `#EBF7F8`, color `#0E7490`, emoji 🫧 17px + text `Calm` 11px/700, `title="Calm corner"`.

Bottom nav (`showBottomNav`): sticky bottom, bg `#FFFFFF`, border-top `1px solid #EDE7DF`, padding `6px 8px calc(6px + env(safe-area-inset-bottom))`; items `flex:1`, min-height 52px, radius 14px, emoji 20px + label 10.5px/800; trailing Calm button 52×52 radius 16 (aria-label "Calm corner", 🫧 only).

Calm action (`onCalm`) → toast **"Calm corner opens: breathing, quiet sounds, no timers"** (not localized).

Toast component: `role="status"`, fixed, bottom 22px, centered (`left:50%; translateX(-50%)`), bg `#1A1A2E`, color `#FFF`, radius 999, padding 11px 20px, 13.5px/700, shadow `0 10px 30px rgba(26,26,46,0.35)`, z-index 50, max-width 80vw; auto-clears after 3400 ms.

Read-aloud (`onReadAloud`, on home/discovery/preview/presym): toast **"Reading this page aloud…"** + `SpeechSynthesisUtterance(greeting + ". " + (isDisc ? discTitle : missionTitle))` (try/catch-wrapped).

---

## 7. Screen specs

### 7.1 HOME (isHomeLike layout; screens `home`, `homeEmpty`, `homeHw`, `homeOffline`; all profiles except Pre-Symbolic)
Content column: `flex:1; padding:var(--pad) var(--pad) 90px; column; gap:var(--gap); max-width:920px; margin:0 auto`.

Region order:
1. **Offline banner** (only `homeOffline`) — `role="status"`, `data-el="soft"`, margin `14px 20px 0` (rendered above the column), bg `#FFF7E6`, border `1.5px solid #F4D9A6`, radius 14px, padding 10px 14px, 13.5px/700 `#8A5A00`: **"📴 You're offline. Your work saves on this device and syncs later."** (hardcoded English — not run through `T()`).
2. **Greeting row**: kid avatar circle (§5.1) · greeting (Fredoka 600, `var(--h1)`, `#1F1B16`) · sub-greeting (`var(--sub)`, `#6B6459`, 600) · right 48px round 🔊 button (`aria-label="Read this page aloud"`, border `1.5px solid #E4DCD2`, bg `#FFFFFF`, 19px).
   - `greeting` = prefix + kid name + (`"!"` only when prek2 and not presym). Prefix: presym `"Hi, "`/ES `"Hola, "`; g912 `"Welcome back, "`/`"Hola de nuevo, "`; else `"Good morning, "`/`"Buenos días, "`. Examples: `Good morning, Jay`, `Welcome back, Noah`, `Good morning, Ava!`.
   - `subGreeting`: offline → `Working offline — everything still counts.` / `Sin conexión — todo cuenta igual.`; homeEmpty → `Ready when you are. No rush.` / `Cuando estés listo. Sin prisa.`; g912 → `Picking up where you left off.` / `Retomando donde quedaste.`; else → `You're doing great this week.` / `¡Vas muy bien esta semana!`.
3. **Mission card** (`missionShow` — always true; `<section data-el="card" aria-label="Your next mission">`): bg `#FFFFFF`, radius `var(--rad)`, border `1px solid #EFE8DF`, shadow `0 10px 28px rgba(124,58,237,0.10)`, padding `var(--cardpad)`, top accent strip 6px `linear-gradient(90deg,#7C3AED,var(--tut))` at opacity 0.9.
   - Tutor avatar `role="img" aria-label="Nova"`, size `var(--tutsz)`, radius 24%, bg `var(--tutbg)` + `packages/brand/assets/tutors/nova.png`.
   - Kicker (12.5px/800, uppercase, letter-spacing 0.06em, color `var(--tut)`): resume → `Continue your mission` / `Continúa tu misión`; homeEmpty → `Suggested next` / `Sugerido para ti`.
   - Title `<h2>` (Fredoka 600, `var(--h2)`): by age — prek2 `Counting to 20`; g35 `Comparing fractions`; g68 `Ratios & proportions`; g912 `Quadratic functions`. homeEmpty overrides: g912 `Start your next unit in Algebra II`, else `Start something new with Nova`.
   - Meta line (`var(--sub)`, `#6B6459`, 600): resume → `Practice · step 3 of 5 · about 10 min left` / `Práctica · paso 3 de 5 · unos 10 min`; homeEmpty → `New lesson · Learn stage` / `Lección nueva · etapa Aprender`.
   - Saved chip (`missionSaved = !homeEmpty`): pill bg `#ECFDF5`, border `1px solid #A7F3D0`, color `#047857`, 12px/700: **"✓ Saved where you left off"** (✓ aria-hidden; not localized).
   - Stage meter (`missionSteps = !homeEmpty && !nonverbal && !lowverbal`), `aria-label` = **"Stage 4 of 6, Practice"**: 6 dots for `STAGES = ["Get Ready","Learn","Try Together","Practice","Show What You Know","Reflect"]`; each dot height 8px radius 999, `flex:1` (current stage index 3 gets `flex:2.2`); fill: index<3 `#10B981` (done), index 3 `#7C3AED` (current), else `#E7DFD4`; dot `title` = stage name; trailing text **"Practice — 4 of 6 stages"** (12.5px/700 `#6B6459`).
   - Primary CTA (`data-el="cta"`, `onMissionGo` → `W2 Tutor Workspaces.dc.html`): min-height `var(--ctah)`, padding 0 26px, radius 999, `linear-gradient(135deg,#7C3AED,#6D28D9)` (hover `#6D28D9→#5B21B6`, active `scale(0.98)`), white, Fredoka 600 `var(--ctafs)`, shadow `0 8px 20px rgba(91,33,182,0.35)`; leading icon `▶` (resume) or `✦` (homeEmpty). Label: nonverbal → `Go`/`Ir`; homeEmpty → g912 `Start unit`/`Empezar unidad` else `Start with Nova`/`Empezar con Nova`; g912 resume → `Resume lesson`/`Reanudar lección`; else → `Continue with Nova`/`Continuar con Nova`.
   - Secondary button (`goDisc`): min-height 48, padding 0 18px, radius 999, border `1.5px solid #E4DCD2`, bg `#FFFFFF`, color `#5B4B8A`, 14.5px/800 (hover border `#C4B5FD`, bg `#F8F5FF`): `Choose something different` / `Elegir algo diferente`.
4. **Homework card** (only `homeHw`; `<section data-el="card" aria-label="Homework">`): bg `#FFFFFF`, radius `var(--rad)`, border `1.5px solid #BAE6FD`, padding 16px 18px. Leading 44px tile radius 14 bg `#E0F2FE` with 📝 (20px). Title 15.5px/800: `1 homework assignment is open` / `1 tarea está abierta`. Sub 13px/600 `#6B6459`: **"Fractions worksheet · added by you, yesterday"** (not localized). Buttons: `Keep going`/`Seguir` (48px, radius 999, bg `#0891B2` hover `#0E7490`, white 14px/800) → `W3 Homework Helper.dc.html`; `Get help with new homework`/`Ayuda con tarea nueva` (border `1.5px solid #BAE6FD`, bg `#F0F9FF`, color `#0E7490`) → `W3 Homework Helper.dc.html`.
5. **Recommendations** (`recShow = isHomeLike && recCount>0 && !offline`; `<section aria-label="Made for you">`): heading `<h3>` Fredoka 600 `var(--h3)`: Low Verbal → `For you`/`Para ti`, else `Made for you`/`Hecho para ti`. (A pill **"Updates when you're back online"** exists in markup gated by `recWhyNote`, which is hardcoded `false` — dead code, never shows.) Grid `recCols`, gap 12.
   - `recCount`: std 3; supported/lowverbal 2; nonverbal/presym 0.
   - Cards (buttons, `data-el="card"`, bg `#FFFFFF`, border `1px solid #EFE8DF`, radius `var(--rad)`, padding 14, gap 12, shadow `0 2px 8px rgba(31,27,22,0.05)`, hover shadow `0 8px 22px rgba(31,27,22,0.10)` + border `#DDD2C4`): 52px tutor avatar tile; title 14.5px/800; why 12.5px/600 `#6B6459`; verb link 12.5px/800 in tutor accent color with ` →`. All navigate to `{screen:"preview"}`.
   - Card 1 (sage, accent `#10B981`): title `Reading: 'The Long Walk'` (Low Verbal: `Read with Sage`); why `Sage has a reading activity ready` (LV: `New story`); verb `Read`.
   - Card 2 (spark, `#F59E0B`): `Sink or float?` (LV: `Science with Spark`); why `Because you loved last week's water lab` (LV: `Fun test`); verb `Explore`.
   - Card 3 (compass, `#F97316`, Standard only): `Plan my week`; why `A 5-minute check-in with Compass`; verb `Plan`.
6. **Journey strip** (`journeyShow = isHomeLike && std`; `<section data-el="soft" aria-label="My journey">`): bg `#F6F1EA`, border `1px solid #EDE4D8`, radius `var(--rad)`, padding 16px 18px. Title `<h3>`: g912 `This unit`/`Esta unidad`, else `My journey`/`Mi camino`. Right star pill (bg `#FFFFFF`, border `1px solid #F1E4C8`, radius 999, 13px/800, `#946300`): `⭐` + g912 `240 pts` else `12 stars`. Horizontal scroll row of 5 nodes (each `flex:none`, width 132px, radius 14px, padding 10px 12px; icon 15px, name 11.5px/700, tag 10.5px/700 at 0.75 opacity):
   | Name | Icon | Tag | Style |
   |---|---|---|---|
   | `Equal parts` | ✅ | `Done` | bg `#FFFFFF`, border `1px solid #E7DFD4` |
   | `Halves & fourths` | ✅ | `Done` | same |
   | `Comparing fractions` | 🔵 | `Now` | bg `#FFFFFF`, border `2px solid #7C3AED` |
   | `Fractions on a line` | ⚪ | `Up next` | transparent, border `1.5px dashed #DDD2C4`, color `#6B6459` |
   | `Mixed numbers` | ⚪ | `Up next` | same |
7. **AAC quick-words strip** (`aacShow = nonverbal && isHome`): sticky bottom `role="toolbar" aria-label="Quick words"`, bg `#FFFFFF`, border `1.5px solid #E4DCD2`, radius 20, padding 10, shadow `0 -4px 18px rgba(31,27,22,0.08)`. Four equal buttons (min-height 64, radius 14, emoji 22px + label 12.5px/800 `#1F1B16`; not localized):
   | Emoji | Label | bg | border |
   |---|---|---|---|
   | ✅ | `Yes` | `#DCFCE7` | `#86EFAC` |
   | ❌ | `No` | `#FEE2E2` | `#FCA5A5` |
   | 🖐️ | `Help` | `#FFF7E6` | `#F4D9A6` |
   | 🫧 | `Break` | `#EBF7F8` | `#BFE3E8` |
   Tap → toast `AAC: "Yes" spoken aloud` (etc. with the label).

### 7.2 HOME — Pre-Symbolic (`isPresym`: lv `presym` + any home screen; label "Home — Pre-Symbolic"; route `/learner/home`)
Fully bespoke layout (no nav, no mission card, no recs/journey/AAC): `flex:1; column; padding:26px; gap:20px; bg:#FAF7F4`.
1. Header: `apps/web/public/assets/avatar-ava.png` 64px circle (border 3px `#FFFFFF`, shadow `0 2px 10px rgba(31,27,22,0.14)`) + **"Hi, Ava"** (Fredoka 600, 30px — hardcoded, ignores age-band chip) + right 64px round 🔊 button (`aria-label="Hear this page"`, border 2px `#E4DCD2`, 26px glyph).
2. "Today" strip (`aria-label="Today"`): white card radius 24, border `1px solid #EFE8DF`, padding 14px 16px; three tiles (aspect-ratio 1.5, radius 16, 38px emoji) separated by `→` (26px, `#B9AFA2`):
   - 🔢 on `#EDE9FE` + label **"✓ Done"** (15px/800, `#047857`)
   - 📚 on `#D1FAE5` with border `3px solid #10B981` + label **"Now"** (`#1F1B16`)
   - 🫧 on `#FEF3C7`, whole tile at opacity 0.65 + label **"Then"** (`#6B6459`)
3. Giant CTA (`data-el="cta"`, `onMissionGo` → W2): `flex:1`, min-height 180px, radius 28, `linear-gradient(150deg,#7C3AED,#6D28D9)`, shadow `0 14px 34px rgba(91,33,182,0.35)`, active `scale(0.98)`; contains `packages/brand/assets/tutors/sage.png` 96px (radius 24%, bg `rgba(255,255,255,0.2)`) + **"Play with Sage"** (Fredoka 600, 34px, white).
4. Two support buttons (min-height 96, radius 24, 19px/800, 32px emoji, gap 16):
   - 🖐️ **"Help"** — border `2.5px solid #F4D9A6`, bg `#FFF7E6`, color `#8A5A00` → `onHelp` toast **"Help: notifies caregiver + shows AAC help board"**.
   - 🫧 **"Break"** — border `2.5px solid #BFE3E8`, bg `#EBF7F8`, color `#0E7490` → `onCalm` toast (§6).
Pre-Symbolic copy is not localized except the greeting prefix (`Hi, `/`Hola, `) — but this layout hardcodes "Hi, Ava".

### 7.3 TUTOR DISCOVERY (`disc`, `discAll`, `discLoading`, `discEmpty`; route `/learner/tutors`[`?all=1`])
Column: `padding:var(--pad) var(--pad) 90px; gap:var(--gap); max-width:980px`.

Header row (all discovery states): 48px round `←` back button (`aria-label="Back to home"` → `goHome` = `{screen:"home"}`), `<h2>` `discTitle` (Fredoka 600 `var(--h2)`), right 48px round 🔊 (`aria-label="Read this page aloud"`).
- `discTitle`: lowverbal or nonverbal → `Pick a friend` / `Elige un amigo`; prek2 → `Who do you want to learn with?` / `¿Con quién quieres aprender?`; else → `Choose a tutor` / `Elige un tutor`.

**Loading state (`discLoading`)**: grid `recCols` (`role="status" aria-label="Loading tutors"`) of 6 `.skel` shimmer blocks, height 104px, radius `var(--rad)`; centered caption **"Getting your tutors ready…"** (13px/700, `#6B6459`). Reached via rail, or automatically from `discEmpty` → "Try again" (`onRetryReg`): sets `{screen:"discLoading"}` then after **1400 ms** → `{screen:"disc"}`.

**Registry-unavailable state (`discEmpty`)**: centered `data-el="card"` (bg `#FFFFFF`, border `1px solid #EFE8DF`, radius `var(--rad)`, padding 34px 24px, text-center):
- `apps/web/public/assets/cloud-coach.png` height 76px, opacity 0.9.
- H: **"The tutors can't come out right now"** (Fredoka 600, 22px).
- Body (14.5px/600, `#6B6459`, max-width 380, lh 1.5): **"Something on our side isn't working. Your work is safe. Let's try again in a moment."**
- Buttons: **"Try again"** (`data-el="cta"`, 48px, radius 999, bg `#7C3AED` hover `#6D28D9`, white 14.5px/800) → `onRetryReg`; **"Tell my grown-up"** (border `1.5px solid #E4DCD2`, bg `#FFFFFF`, `#5E5750`) → `onHelp` toast.
- Footnote (12px/600, `#989084`): **"Last updated 9:32 AM · aivo status: tutors unavailable"**.
(This state's copy is not localized.)

**Body state (`discBody` = disc/discAll)** — section order:
1. **Continue with…** (`contShow` — always on in body): `<h3>` `Continue with…` / `Continuar con…`. Single full-width card button (`data-el="card"`, border `1.5px solid #DDD1FB`, radius `var(--rad)`, padding 16, shadow `0 6px 18px rgba(124,58,237,0.10)`, hover border `#C4B5FD`) → `onMissionGo` (W2). Contents: `packages/brand/assets/tutors/nova.png` 60px tile (bg `#EDE9FE`); **"Nova · Comparing fractions"** (16px/800); **"Practice · step 3 of 5 · saved 20 min ago"** (13px/600 `#6B6459`); trailing pill **"Continue"** (`data-el="cta"`, 48px, radius 999, bg `#7C3AED`, white 14px/800). Not localized.
2. **Made for you today** (`aria-label="Made for you today"`): `<h3>` `Made for you today` / `Hecho para ti hoy`. Grid `recCols` of `madeCards` = the home rec cards (same copy/behavior as §7.1.5, including Low Verbal variants); when `recCount === 0` (Non-Verbal/Pre-Symbolic) falls back to a single card: sage avatar, title **"Read with Sage"**, why **"New story today"**, verb **"Read"** → preview.
3. **Recently visited** (`recentShow = discBody && !prek2 && !supported && !lowverbal` — i.e. Standard or Non-Verbal, age not Pre-K–2): `<h3>` `Recently visited` / `Visitados hace poco`. Horizontal scroll of pill buttons (border `1.5px solid #EFE8DF`, bg `#FFFFFF`, radius 999, padding 8px 16px 8px 8px, 13.5px/800; 36px circular tutor avatar; trailing time 11.5px/700 `#989084`; hover border `#DDD2C4`) → preview:
   - Nova — `Yesterday`; Sage — `2 days ago`; Harmony — `Last week` (times not localized).
4. **What do you want to do?** (`intentShow = discBody && (std || supported)`; `aria-label="Explore by what I want to do"`): `<h3>` `What do you want to do?` / `¿Qué quieres hacer?`. Wrapping chip buttons (min-height 48, radius 999, padding 8px 16px, 14px/800 `#1F1B16`, emoji 17px; bg = mapped tutor tint; border `1.5px solid` tutor accent + `55` alpha suffix; hover `translateY(-1px)`) — all → preview. Labels (not localized):
   | Emoji | Label | Tutor (colors) |
   |---|---|---|
   | 🔢 | `Work with numbers` | nova |
   | 📖 | `Read or write` | sage |
   | 🔬 | `Explore science` | spark |
   | 🛠️ | `Make something` | forge |
   | 🗣️ | `Practice speaking` | echo |
   | 💜 | `Understand feelings` | harmony |
   | 🗓️ | `Plan my work` | compass |
   | 🏃 | `Move my body` | vigor |
   | 🎨 | `Create art or music` | muse |
5. **All tutors** (`aria-label="All tutors"`): header `<h3>` `All tutors` / `Todos los tutores` + count **"14 tutors"** (12.5px/700 `#989084`; hardcoded).
   - Collapse rule: `collapseAll = (prek2 || supported || lowverbal || nonverbal) && screen !== "discAll"`; `allCollapsed = discBody && collapseAll && !state.allOpen`. When collapsed, grid is hidden and a right-aligned button shows: `Show all tutors` / `Ver todos los tutores` (48px, radius 999, border `1.5px solid #E4DCD2`, bg `#FFFFFF`, `#5B4B8A`, hover bg `#F8F5FF`) → `onExpandAll` = `{allOpen:true}`. Screen `discAll` and Standard-profile (non-prek2) `disc` always show the grid. (Pre-Symbolic is *not* in the collapse list, so it also gets the open grid.)
   - Grid `tutCols` (see §3), gap 12; 14 tutor card buttons in `TUT` order (nova → muse). Card: `data-el="card"`, bg `#FFFFFF`, border `1px solid #EFE8DF` (unavailable: `#F4D9A6`), radius `var(--rad)`, padding 14, gap 12, align-items flex-start; locked/unavailable get bg `#FDFBF8`; hover shadow `0 8px 22px rgba(31,27,22,0.10)`. Avatar 56px tile; locked/unavailable avatars get `filter:grayscale(0.4) opacity(0.8)`, and locked avatars an overlay 🔒 badge (22px circle, bg `#FFF`, border `1.5px solid #E4DCD2`).
   - Row contents: name (15px/800) + optional badge pill (10.5px/800, uppercase, radius 999, padding 2px 8px); subject (12px/700, tutor accent color); promise line (12.5px/600, `#6B6459`, lh 1.35); action verb (12.5px/800, ` →`).
   - Per-tutor derived values:
     | Tutor | Badge (text / fg on bg) | Promise shown | Verb | Verb color | Tap target |
     |---|---|---|---|---|---|
     | Nova | `For you` — `#5B21B6` on `#EDE9FE` | normal | `Jump back in` | `#7C3AED` | preview |
     | Sage | `For you` — `#5B21B6` on `#EDE9FE` | normal | `Jump back in` | `#10B981` | preview |
     | Harmony | `Recent` — `#5B21B6` on `#EDE9FE` | normal | `Jump back in` | `#8B5CF6` | preview |
     | Echo | `Unavailable` — `#8A5A00` on `#FFF7E6` | **"Echo is resting right now — check back soon."** | `Notify me` | `#8A5A00` | stays on `disc` (no-op nav) |
     | Cadence / Lingua / Muse | `Ask to unlock` — `#6B6459` on `#F1EBE2` | normal | `See why` | `#6B6459` | `{screen:"locked", lock:"idle"}` |
     | All others (Spark, Chrono, Pixel, Atlas, Vigor, Forge, Compass) | none | normal | `Meet Spark` etc. (`"Meet " + name`) | tutor accent | preview |
   - `aria-label` per card: `"{Name}, {Subject}"` + `", locked"` / `", unavailable"` when applicable.
   - Note: prototype always previews **Nova** regardless of which unlocked tutor is tapped, and always opens the **Cadence** locked page for any locked tutor.

### 7.4 TUTOR PREVIEW (`preview`; label `Tutor preview — Nova`; route `/learner/tutors/nova`)
Column max-width 760px, gap 16.
1. Header: 48px round `←` (`aria-label="Back to tutors"` → `goDisc`) + kicker **"Tutor preview"** (13px/800, uppercase, letter-spacing 0.06em, `#989084`).
2. Hero card (`data-el="card"`, bg `#FFFFFF`, border `1px solid #EFE8DF`, radius `var(--rad)`, overflow hidden):
   - Hero band: `linear-gradient(140deg,#EDE9FE,#F5F3FF 60%,#FFFFFF)`, padding 26; `packages/brand/assets/tutors/nova.png` 110px (radius 26%, bg `#EDE9FE`, shadow `0 10px 26px rgba(124,58,237,0.25)`, alt "Nova"); `<h2>` **"Nova"** (Fredoka 600, 32px); badge **"MATHEMATICS"** (12px/800, `#5B21B6` on `#EDE9FE`, radius 999, padding 4px 12px); tagline **"“Let's make numbers make sense.”"** (curly quotes in source; 16.5px/700, `#5B4B8A`); meta **"Recommended for you · you visited Nova yesterday"** (13px/600, `#6B6459`).
   - Body (padding 20px 26px 26px, gap 14): `<h3>` **"What we can do together"** (Fredoka 600, 18px). Grid `prevCols`, gap 10, of `data-el="soft"` tiles (bg `#FAF7F2`, border `1px solid #F0E9DF`, radius 16, padding 12px 14px; emoji 20px; title 13.5px/800; desc 12px/600 `#6B6459`):
     - 🧮 **"Fraction blocks"** — **"See and move the pieces"**
     - ✏️ **"Scratchpad"** — **"Work it out your way"**
     - 💡 **"Show another way"** — **"New view when stuck"**
   - CTA row: **"Start with Nova"** (`data-el="cta"`, min-height 56, padding 0 26px, radius 999, `linear-gradient(135deg,#7C3AED,#6D28D9)` hover `#6D28D9→#5B21B6`, white, Fredoka 600 18px, shadow `0 8px 20px rgba(91,33,182,0.35)`) → `W2 Tutor Workspaces.dc.html`; secondary **"🔊 Hear about Nova"** (48px, border `1.5px solid #E4DCD2`, bg `#FFFFFF`, 14px/800, `#5E5750`) → `onReadAloud`.
   - Footnote: **"Picks up from your saved work when you start."** (12.5px/600, `#989084`).
(Preview copy is not localized.)

### 7.5 LOCKED TUTOR (`locked`; label `Locked tutor — Cadence`; route `/learner/tutors/cadence`; sub-state machine `lock ∈ idle|sending|sent|failed`)
Column max-width 640px, gap 16.
1. Header: 48px round `←` (`aria-label="Back to tutors"` → `goDisc`) + kicker **"Cadence · Music & Rhythm"** (13px/800, uppercase, `#989084`).
2. Card (`data-el="card"`, bg `#FFFFFF`, border `1px solid #EFE8DF`, radius `var(--rad)`, padding 30px 26px, centered/text-center): `packages/brand/assets/tutors/cadence.png` 96px (radius 26%, bg `#FAE8FF`, `filter:grayscale(0.35) opacity(0.85)`, alt "Cadence") with 🔒 overlay badge (32px circle, bg `#FFF`, border `1.5px solid #E4DCD2`, 15px glyph). Then per lock state (headings Fredoka 600 24px; body 15px/600 `#6B6459` lh 1.55 max-width 400):
   - **idle**: H **"Cadence isn't in your plan yet"** (`#1F1B16`). Body **"Music with Cadence is part of the expansion pack. A grown-up on your account can turn it on. Want to ask them?"** Buttons: **"Ask my grown-up"** (`data-el="cta"`, min-height 52, padding 0 24px, radius 999, bg `#7C3AED` hover `#6D28D9`, white, Fredoka 600 16.5px) → `onAskGrownup`; **"Back to my tutors"** (48px, border `1.5px solid #E4DCD2`, bg `#FFFFFF`, 14px/800, `#5E5750`) → `goDisc`.
   - **sending**: H **"Sending your note…"**; `.skel` shimmer bar 12px×180px radius 999.
   - **sent**: H **"Your note is on its way ✓"** (color `#047857`). Body **"We told your grown-up you'd like to try Cadence. You'll see Cadence light up here if they say yes."** Buttons: **"Keep exploring"** (`data-el="cta"`, 52px, bg `#7C3AED`, 15px/800) → `goDisc`; **"Back to Nova"** (48px outline) → `onMissionGo` (W2).
   - **failed**: H **"Hmm, the note didn't send"** (color `#B45309`). Body **"That's okay — nothing is lost. Check your internet, or try again."** Buttons: **"Try again"** (`data-el="cta"`, 52px, bg `#7C3AED`, 15px/800) → `onAskGrownup`; **"Back to my tutors"** (48px outline) → `goDisc`.
(Locked-screen copy is not localized.)

---

## 8. Support-profile matrix (what exactly changes)

| Feature | Standard (`std`) | Supported (`supported`) | Low Verbal (`lowverbal`) | Non-Verbal (`nonverbal`) | Pre-Symbolic (`presym`) |
|---|---|---|---|---|---|
| Home layout | full | full | full | full + AAC strip | **bespoke Pre-Symbolic screen (§7.2)** |
| App nav (side/bottom) | yes | yes | yes | **none** | **none** |
| `--gap` | 16px | **20px** | **20px** | 16px | n/a (fixed 20px layout) |
| `--sub` | 13.5px | **15px** | 13.5px | 13.5px | n/a |
| `--ctah` | 56px (64 if prek2) | **64px** | **64px** | 56px (64 if prek2) | n/a (giant 180px CTA) |
| Mission stage meter | shown (resume) | shown (resume) | **hidden** | **hidden** | n/a |
| Mission CTA label | `Continue with Nova` etc. | same as std | same as std | **`Go`** | `Play with Sage` |
| Rec cards on home | 3 | 2 | 2, **simplified copy** (`Read with Sage`/`New story`, `Science with Spark`/`Fun test`) | 0 (section hidden) | 0 |
| Rec heading | `Made for you` | `Made for you` | **`For you`** | — | — |
| Journey strip | **shown** | hidden | hidden | hidden | hidden |
| AAC quick words (Yes/No/Help/Break) | no | no | no | **yes (home)** | no (Help/Break buttons instead) |
| Discovery title | `Choose a tutor` (`Who do you want to learn with?` if prek2) | same rule | **`Pick a friend`** | **`Pick a friend`** | age rule (`Choose a tutor` at default age) |
| "Recently visited" | shown (unless prek2) | **hidden** | **hidden** | shown (unless prek2) | shown (unless prek2) |
| Intent chips ("What do you want to do?") | **shown** | **shown** | hidden | hidden | hidden |
| All-tutors grid on `disc` | open | **collapsed behind `Show all tutors`** | **collapsed** | **collapsed** | open (presym not in collapse list) |
| (`discAll` always shows the open grid for every profile) | | | | | |

## 9. Age-band / register matrix

| Feature | Pre-K–2 (`prek2`, Ava) | 3–5 (`g35`, Jay — default) | 6–8 (`g68`, Maya) | 9–12 (`g912`, Noah) |
|---|---|---|---|---|
| Greeting | `Good morning, Ava!` (exclamation) | `Good morning, Jay` | `Good morning, Maya` | `Welcome back, Noah` |
| Default sub-greeting | `You're doing great this week.` | same | same | `Picking up where you left off.` |
| Mission title | `Counting to 20` | `Comparing fractions` | `Ratios & proportions` | `Quadratic functions` |
| homeEmpty mission title | `Start something new with Nova` | same | same | `Start your next unit in Algebra II` |
| homeEmpty CTA | `Start with Nova` | same | same | `Start unit` |
| Resume CTA | `Continue with Nova` | same | same | `Resume lesson` |
| `--rad` | 28px | 22px | 22px | 16px |
| `--h1`/`--h2`/`--h3` | 30/26/19 | 26/23/16.5 | 26/23/16.5 | 22/20/16.5 |
| `--avsz`/`--tutsz` | 62/84px | 50/72px | 50/72px | 50/72px |
| `--ctah`/`--ctafs` | 64px/21px | 56/17.5 | 56/17.5 | 56/17.5 |
| Journey title / stars | `My journey` / `12 stars` | same | same | `This unit` / `240 pts` |
| Nav mascot (cloud-coach) | shown | shown | hidden | hidden |
| Discovery title | `Who do you want to learn with?` | `Choose a tutor` | `Choose a tutor` | `Choose a tutor` |
| Recently visited | hidden | shown* | shown* | shown* (*profile rules §8 apply) |
| All-tutors on `disc` | collapsed | open* | open* | open* (*std profile) |

## 10. Localization (Español) — full string table (EN → ES)

Greeting prefixes: `Hi, `→`Hola, `; `Welcome back, `→`Hola de nuevo, `; `Good morning, `→`Buenos días, `.
Sub-greetings: `Working offline — everything still counts.`→`Sin conexión — todo cuenta igual.`; `Ready when you are. No rush.`→`Cuando estés listo. Sin prisa.`; `Picking up where you left off.`→`Retomando donde quedaste.`; `You're doing great this week.`→`¡Vas muy bien esta semana!`.
Mission: `Suggested next`→`Sugerido para ti`; `Continue your mission`→`Continúa tu misión`; `Go`→`Ir`; `Start unit`→`Empezar unidad`; `Start with Nova`→`Empezar con Nova`; `Resume lesson`→`Reanudar lección`; `Continue with Nova`→`Continuar con Nova`; `New lesson · Learn stage`→`Lección nueva · etapa Aprender`; `Practice · step 3 of 5 · about 10 min left`→`Práctica · paso 3 de 5 · unos 10 min`.
Recs: `For you`→`Para ti`; `Made for you`→`Hecho para ti`.
Journey: `This unit`→`Esta unidad`; `My journey`→`Mi camino`.
Discovery: `Pick a friend`→`Elige un amigo`; `Who do you want to learn with?`→`¿Con quién quieres aprender?`; `Choose a tutor`→`Elige un tutor`.
Nav: `Home`→`Inicio`; `Learn`→`Aprender`; `Homework`→`Tarea`; `Rewards`→`Premios`; rewards toast `Rewards live in your journey strip on Home`→`Los premios viven en tu camino, en Inicio`.
Buttons/headings (`t*` keys): `Choose something different`→`Elegir algo diferente`; `Continue with…`→`Continuar con…`; `Made for you today`→`Hecho para ti hoy`; `Recently visited`→`Visitados hace poco`; `What do you want to do?`→`¿Qué quieres hacer?`; `All tutors`→`Todos los tutores`; `Show all tutors`→`Ver todos los tutores`; `1 homework assignment is open`→`1 tarea está abierta`; `Keep going`→`Seguir`; `Get help with new homework`→`Ayuda con tarea nueva`.
**Not localized in prototype** (English-only even in ES mode): offline banner, saved chip, stage names/labels, rec card titles/whys/verbs, journey node names/tags/star text, AAC labels, homework sub-line, "Continue with…" card contents & `Continue` pill, intent chip labels, recent-visit times, `14 tutors` count, tutor names/subjects/promises/badges/verbs, entire discEmpty / preview / locked screens, calm/help/read-aloud toasts, Pre-Symbolic screen (except greeting rule, which its hardcoded "Hi, Ava" bypasses).

## 11. State machines, timers & data rules

- **Toast**: `say(t)` → shows toast, auto-clear after **3400 ms** (single timer, restarted per call).
- **Lock / "Ask my grown-up"** (`onAskGrownup`): `lock:"idle" → "sending"`; after **900 ms** resolves to `"sent"` or `"failed"`. Outcome alternates via internal `this._failNext` flip-flop: 1st attempt succeeds (`sent`), 2nd fails (`failed`), 3rd succeeds, etc. `failed → Try again` re-runs the same machine. Entering the locked screen from anywhere resets `lock:"idle"` (rail item 9 forces `"sent"`).
- **Registry retry** (`onRetryReg`): `discEmpty → discLoading` immediately, then after **1400 ms** → `disc` (success).
- **All-tutors expansion**: `allOpen` sticky boolean set by `Show all tutors`; rail item `5 · Personalized` resets `allOpen:false`. `discAll` ignores collapse entirely (`?all=1` route).
- **Mission progress model**: fixed 6-stage ladder `Get Ready → Learn → Try Together → Practice → Show What You Know → Reflect`; current = stage 4 (Practice), stages 1–3 complete. Resume metadata: "step 3 of 5", "about 10 min left", saved "20 min ago".
- **Read-aloud**: toast + Web Speech synthesis of `greeting + ". " + (discTitle on discovery screens, else missionTitle)`.
- **Nav current-tab rule**: `home` tab active iff screen starts with `home`; otherwise `learn` tab active.
- Recommendation count rule: `recCount = std?3 : (supported||lowverbal)?2 : 0`; recs hidden while offline (`recShow` requires `!sOffline`); `recWhyNote` (offline "Updates when you're back online" pill) permanently `false`.

## 12. Distinct screen/state combos (15)

1. `home` (resume) · 2. `homeEmpty` · 3. `homeHw` · 4. `homeOffline` · 5. `home` + `presym` (Pre-Symbolic home) · 6. `home` + `g912`/`std` (High-school home) · 7. `disc` (personalized) · 8. `discAll` · 9. `discLoading` · 10. `discEmpty` · 11. `preview` · 12. `locked`+`idle` · 13. `locked`+`sent` (rail) · 14. `locked`+`sending` (transient, via interaction) · 15. `locked`+`failed` (via alternating failure). Each cross-multiplies with 6 devices × 5 profiles × 4 age bands × 2 locales × 3 QA toggles per the rules in §3/§4/§8/§9.

## 13. Asset inventory (all paths verbatim)

- `apps/web/public/assets/aivo-logo-purple.png` (rail logo, alt "AIVO Learning")
- `apps/web/public/assets/cloud-coach.png` (nav mascot 42px; discEmpty illustration 76px)
- `apps/web/public/assets/avatar-ava.png`, `avatar-jay.png`, `avatar-maya.png`, `avatar-noah.png` (learner avatars)
- `packages/brand/assets/tutors/{nova,sage,spark,chrono,pixel,echo,harmony,atlas,cadence,vigor,lingua,forge,compass,muse}.png` (tutor art; nova used at 60/72–84/110px, sage 96px presym, cadence 96px locked)
- Design system: `_ds/aivo-learning-design-system-ef9c60ee-de58-41ce-9a36-c83b828bd0aa/{colors_and_type.css, styles.css, _ds_bundle.js}`; runtime `./support.js`
- Sibling flows: `W2 Tutor Workspaces.dc.html`, `W3 Homework Helper.dc.html`

## 14. Color quick reference (hex)

Canvas bg `#FAF7F4`; shell bg `#EEF1F6`; text primary `#1F1B16`; text secondary `#6B6459`; text muted `#989084`; card border `#EFE8DF`; outline-button border `#E4DCD2`; divider `#EDE7DF`; brand purple `#7C3AED`/`#6D28D9`/`#5B21B6`/`#4C1D95` (HC); accent link text `#5B4B8A`; success `#10B981`/`#047857` (chip `#ECFDF5`/`#A7F3D0`); warning amber `#8A5A00` on `#FFF7E6` border `#F4D9A6`; fail heading `#B45309`; calm teal `#0E7490` on `#EBF7F8` border `#BFE3E8`; homework cyan `#0891B2`, tint `#E0F2FE`/`#F0F9FF`, border `#BAE6FD`; journey soft bg `#F6F1EA` border `#EDE4D8`, star `#946300` border `#F1E4C8`; stage idle `#E7DFD4`; dashed idle `#DDD2C4`; toast `#1A1A2E`; skeleton `#EFEAE4`/`#F8F4EF`; rail grays `#64748B`/`#94A3B8`/`#334155`/`#475569`/`#E2E8F0`/`#F1F5F9`; QA red `#E11D48`; per-tutor accents/tints in §5.2.
