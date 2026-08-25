# W3 — Homework Helper: Implementation Spec

Source: `design_handoff_aivo_redesign/W3 Homework Helper.dc.html` (single-file interactive prototype, DCLogic component). Preview canvas: 1500×940. Tagline in rail header: **"W3 — Homework Helper · one truthful journey"**. Rail footer note (design intent): **"Homework is a mode, not a 15th tutor. Sample: math worksheet → Nova via canonical registry."**

This spec is exhaustive; implementers should not need to reopen the HTML. All copy strings in quotes are VERBATIM (including em-dashes, middots "·", ellipses "…", and emoji).

---

## 0. Global setup

### 0.1 External resources (helmet)
- `./support.js` (prototype harness)
- Design system: `_ds/aivo-learning-design-system-ef9c60ee-de58-41ce-9a36-c83b828bd0aa/colors_and_type.css`, `.../styles.css`, `.../_ds_bundle.js`
- Google Fonts: `Fredoka` (wght 400;500;600;700), `Nunito` (400;600;700;800), `Inter` (400;500;600;700)
- `'Caveat', cursive` is referenced once (OCR fix source snippet) but NOT loaded — falls back to cursive.

### 0.2 Global CSS
- `body`: margin 0; background `#EEF1F6`; font `'Nunito', system-ui, sans-serif`; color `#1F1B16`
- Links: `#6D28D9`, hover `#5B21B6`
- `button`: inherits font; cursor pointer; `:focus-visible` → `outline: 3px solid #7C3AED; outline-offset: 2px`
- Shimmer keyframes for `.skel`: `linear-gradient(90deg, #EFEAE4 25%, #F8F4EF 50%, #EFEAE4 75%)`, background-size 400px 100%, animation `shimmer 1.4s infinite linear` (background-position -400px→400px)

### 0.3 Accessibility-QA attribute CSS (applied on the screen root `data-el="screen"`)
- `[data-rm="1"] *` → `animation: none !important; transition: none !important` (Reduced motion)
- `[data-hc="1"] [data-el="card"]` → `border: 2px solid #1F1B16 !important; box-shadow: none !important; background: #FFFFFF !important` (High contrast)
- `[data-hc="1"] [data-el="soft"]` → `background: #FFFFFF !important; border: 2px solid #1F1B16 !important`
- `[data-hc="1"] [data-el="cta"]` → `background: #4C1D95 !important; box-shadow: none !important; text-decoration: underline`
- `[data-ht="1"] [data-hit="1"]` → `outline: 2px dashed #E11D48 !important; outline-offset: 2px` (48px hit-target QA overlay: every interactive element carries `data-hit="1"`)
- `[data-dys="1"] [data-el="prob"]` → `font-size: 18px !important; line-height: 2 !important; letter-spacing: 0.03em; word-spacing: 0.16em` (Dyslexia-friendly; applies to OCR question text and workspace problem text)

---

## 1. Left control rail (prototype chrome, 264px)

Aside: width 264px; background `#FFFFFF`; border-right `1px solid #E2E8F0`; column layout.

**Header** (padding 16px 16px 12px; border-bottom `1px solid #F1F5F9`):
- Logo image `apps/web/public/assets/aivo-logo-purple.png`, alt **"AIVO Learning"**, height 24px
- Caption: **"W3 — Homework Helper · one truthful journey"** — 12px / 600 / `#64748B` / line-height 1.4

**Group titles** (e.g. "Phase 1 · Capture", "Device", "Support profile", "Accessibility QA"): 10.5px / 700 / letter-spacing 0.08em / `#94A3B8` / uppercase.

**Screen item buttons**: block, full width, text-left, 13px, radius 9px, padding 7px 10px, margin 1px 0; active → background `#EDE9FE`, color `#5B21B6`, weight 700; inactive → transparent, `#334155`, weight 500; hover background `#F5F3FF`.

**Chips** (device / support / QA): pill radius 999px, padding 6px 11px, 12px / 700; ON → border `1.5px solid #7C3AED`, bg `#EDE9FE`, color `#5B21B6`; OFF → border `1.5px solid #E2E8F0`, bg `#FFFFFF`, color `#475569`.

**Footer** (padding 12px 16px; border-top `1px solid #F1F5F9`; 11px / 1.5 / `#94A3B8`): **"Homework is a mode, not a 15th tutor. Sample: math worksheet → Nova via canonical registry."**

### 1.1 Screen options (exact labels → state)
Group **"Phase 1 · Capture"**:
| Rail label | State set |
|---|---|
| "1 · Capture choice" | `screen:"capture"` |
| "2 · Camera" | `screen:"camera"` |
| "Camera — glare warning" | `screen:"camGlare"` |
| "16a · Permission denied" | `screen:"camDenied"` |
| "15a · Upload & processing" | `screen:"processing"` |
| "15b · Offline capture" | `screen:"offlineCap"` |

Group **"Phase 2 · Review"**:
| "3 · Multi-page review" | `screen:"pages"` |
| "4 · Reading check & subject" | `screen:"ocr"` |
| "5 · Recognition error" | `screen:"ocrErr"` |

Group **"Phase 3 · Plan"**:
| "6 · Assignment plan" | `screen:"plan"` |

Group **"Phase 4 · Work"**:
| "7 · One-problem workspace" | `screen:"work"` |
| "8 · Hint ladder" | `screen:"work", hintCard:true, hint:1` (active when `screen==="work" && hintCard`) |
| "9 · Contextual chat" | `screen:"work", chat:true` (active when `screen==="work" && chat`) |
| "10 · Scratchpad" | `screen:"scratch"` |
| "11 · Break" | `screen:"break"` |
| "12 · Save & exit" | `screen:"saveExit"` |
| "13 · Resume" | `screen:"resume"` |

Group **"Phase 5 · Completion"**:
| "14 · Completion summary" | `screen:"done"` |
| "16b · Locked by subscription" | `screen:"subLock"` |

Total rail-selectable screen/state combos: **19** (17 distinct `screen` keys + 2 `work` sub-states).

### 1.2 Device chips (section label "Device")
| Label | Key | w×h | kind |
|---|---|---|---|
| "Web 1440" | `web1440` | 1440×900 | web |
| "Tab landscape" | `tabL` | 1194×834 | tab |
| "Tab portrait" | `tabP` | 834×1100 | tab |
| "Phone 390" | `ph390` | 390×844 | ph |

Derived: `isWeb = kind==="web"`; `isPhone = kind==="ph"`; `narrow = w < 700` (only ph390); `wide = isWeb || dev==="tabL"` (web1440 and tabL).

### 1.3 Support profile chips (section label "Support profile")
| Label | Key |
|---|---|
| "Standard" | `std` |
| "Supported" | `supported` |
| "Low Verbal" | `lowverbal` |
| "Non-Verbal" | `nonverbal` |
| "Pre-Symbolic" | `presym` |

### 1.4 Accessibility QA chips (section label "Accessibility QA")
| Label | State key | Behavior |
|---|---|---|
| "High contrast" | `hc` (toggle) | sets `data-hc="1"` (see 0.3) |
| "Reduced motion" | `rm` (toggle) | sets `data-rm="1"` |
| "Dyslexia-friendly" | `dys` (toggle) | sets `data-dys="1"` |
| "Sound-sensitive" | `snd` (toggle) | toast on enable: "All audio off — captions and visuals only"; on disable: "Audio back on"; when ON, read-aloud shows toast "Sound is off — showing word-by-word highlight instead" instead of TTS |
| "48px hit targets" | `ht` (toggle) | sets `data-ht="1"` (dashed red outlines on all `data-hit` elements) |

---

## 2. Stage / breadcrumb / device frame (prototype chrome)

Main area: background `#EEF1F6`; padding 18px 26px 60px; content centered, max-width 1300px meta row.

**Meta row** (12.5px, `#64748B`): `{{screenLabel}}` (700, `#334155`) · `{{devLabel}}` (= device label + " · " + w + "×" + h, e.g. "Web 1440 · 1440×900") · `{{lvLabel}}` (= profile label + " profile", e.g. "Standard profile") · right-aligned route pill: monospace 11px, bg `#FFFFFF`, border `1px solid #E2E8F0`, radius 999px, padding 4px 10px, color `#475569`, content = route (see §3).

**Device frame**: outer sized `w*scale × h*scale`; `scale = min(1, (main.clientWidth − 60)/w)` (recomputed on window resize; initial `canvasW` 1100). Inner: exact device w×h, `transform:scale(scale)` origin top-left; background `#FAF7F4`; border-radius **34px on phone, 14px otherwise**; box-shadow `0 24px 60px rgba(26,26,46,0.16)`; border `1px solid #E2E8F0`; column flex; overflow hidden.

**Web browser chrome** (web1440 only): 40px bar, bg `#FFFFFF`, border-bottom `1px solid #EDE7DF`; traffic lights 10px circles `#FCA5A5` / `#FDE68A` / `#86EFAC`; centered URL pill (max-width 430px, bg `#F5F2EE`, radius 999px, padding 5px 14px, 11.5px monospace `#8A847C`): text `aivo.app{{route}}` e.g. "aivo.app/learner/homework/new".

**Phone status bar** (ph390 only): 26px, bg `#FAF7F4`, 11px / 700 / `#5E5750`; left "9:41", right "𝗹𝗹𝗹 ▮" (aria-hidden).

**Screen root** (`data-el="screen"`): flex column; bg `#FAF7F4`; carries `data-rm/hc/ht/dys` ("1"/"0") and CSS vars:
- `--rad`: **24px** if profile supported or lowverbal, else **20px**
- `--pad`: **14px** if narrow (ph390), else **24px**
- `--cardpad`: **14px** narrow, else **20px**
- `--h2`: **23px** if supported/lowverbal, else **20px**
- `--ctah` (CTA height): **60px** if supported/lowverbal/nonverbal, else **52px**
- `--ctafs` (CTA font size): **17.5px** if supported/lowverbal, else **15.5px**

---

## 3. Screen registry (route + phase index)

`SCR` map: key → [screenLabel, route, phaseIndex]. Phases: 0=Capture, 1=Review, 2=Plan, 3=Work, 4=Reflect.

| key | screenLabel | route | phase |
|---|---|---|---|
| capture | "Capture choice" | `/learner/homework/new` | 0 |
| camera | "Camera" | `/learner/homework/new/camera` | 0 |
| camGlare | "Camera — glare detected" | `/learner/homework/new/camera` | 0 |
| camDenied | "Camera permission denied" | `/learner/homework/new/camera` | 0 |
| processing | "Upload & processing" | `/learner/homework/hw_205/processing` | 0 |
| offlineCap | "Offline capture" | `/learner/homework/new` | 0 |
| pages | "Multi-page review" | `/learner/homework/hw_205/pages` | 1 |
| ocr | "Reading check & subject" | `/learner/homework/hw_205/review` | 1 |
| ocrErr | "Recognition error" | `/learner/homework/hw_205/review` | 1 |
| plan | "Assignment plan" | `/learner/homework/hw_205/plan` | 2 |
| work | "One-problem workspace" | `/learner/homework/hw_205/q/3` | 3 |
| scratch | "Scratchpad" | `/learner/homework/hw_205/q/3/scratchpad` | 3 |
| break | "Break" | `/learner/homework/hw_205/break` | 3 |
| saveExit | "Save & exit" | `/learner/homework/hw_205/saved` | 3 |
| resume | "Resume" | `/learner/homework/hw_205` | 3 |
| done | "Completion summary" | `/learner/homework/hw_205/summary` | 4 |
| subLock | "Locked by subscription" | `/learner/homework` | 0 |

External navigation targets (prototype `location.href`):
- `W1 Learner Home & Tutor Discovery.dc.html` — from: Back button on `capture`; subLock "Back to my lessons"; saveExit "Back to home"
- `W2 Tutor Workspaces.dc.html` — from: done "Keep practicing with Nova"

---

## 4. Shared in-app chrome (all screens inside the frame)

### 4.1 App header
Bar: bg `#FFFFFF`; border-bottom `1px solid #EDE7DF`; padding 9px 14px; gap 10px.
- **Back button**: 44×44 circle, border `1.5px solid #E4DCD2`, bg `#FFF`, glyph "←" 16px, `aria-label="Back"`. Behavior: if on `capture` → navigate to `W1 Learner Home & Tutor Discovery.dc.html`; otherwise → `screen:"capture"`.
- **Title**: Fredoka / 600 / 16px / `#1F1B16`, ellipsized. **Subtitle** (when non-empty): 11.5px / 700 / `#6B6459`, ellipsized.
- **Tutor chip** (shown when phase ≥ 1 AND screen ≠ `ocrErr`): pill bg `#EDE9FE`, padding 4px 12px 4px 4px; avatar 26×26, border-radius 24%, bg `#EDE9FE` + image `packages/brand/assets/tutors/nova.png` (cover); text **"Nova"** 12px / 800 / `#5B21B6`.
- **Session chip** (`role="status"`, 11.5px / 800, pill, padding 4px 11px):
  - Default: **"✓ Saved"** — color `#047857`, bg `#ECFDF5`, border `1px solid #A7F3D0`
  - On `offlineCap` only: **"📴 Offline"** — color `#8A5A00`, bg `#FFF7E6`, border `1px solid #F4D9A6`

Header title/subtitle per screen (verbatim):
| screen | hdrTitle | hdrSub |
|---|---|---|
| capture | "Get help with homework" | "AIVO helps you think — it won't do it for you" |
| camera | "Take a photo" | "Line the page up inside the corners" |
| camGlare | "Take a photo" | "Line the page up inside the corners" |
| camDenied | "Camera" | (none) |
| processing | "Uploading your pages" | (none) |
| offlineCap | "Uploading your pages" | (none) |
| pages | "Fractions worksheet" | "3 pages captured" |
| ocr | "Check my reading" | "Fix anything AIVO got wrong before we start" |
| ocrErr | "Check my reading" | (none) |
| plan | "Your plan" | "Fractions Practice — Week 12" |
| work | "Fractions worksheet" | "Question 3 of 5 · with Nova" |
| scratch | "Fractions worksheet" | "Scratchpad" |
| break | "Break" | (none) |
| saveExit | "Fractions worksheet" | (none) |
| resume | "Fractions worksheet" | (none) |
| done | "Fractions worksheet" | "Session summary" |
| subLock | "Homework Helper" | (none) |

### 4.2 Phase bar
`aria-label="Homework journey"`; padding 10px 16px 0; hidden on `camera`, `camGlare`, `subLock`, `break`. Five segments named **"Capture", "Review", "Plan", "Work", "Reflect"** (title attribute): 7px tall pills; current phase gets flex 2 (others flex 1); colors — completed `#10B981`, current `#7C3AED`, future `#E7DFD4`. Right of segments: current phase name, 11px / 800 / `#6B6459`.

### 4.3 Toast
`role="status"`; fixed, bottom 22px, centered; bg `#1A1A2E`; white; radius 999px; padding 11px 20px; 13.5px / 700; shadow `0 10px 30px rgba(26,26,46,0.35)`; max-width 80vw; auto-dismiss after **3200ms** (timer resets on new toast).

### 4.4 CTA style (primary buttons `data-el="cta"` unless noted)
Gradient `linear-gradient(135deg,#7C3AED,#6D28D9)`; white; Fredoka 600; height `var(--ctah)`; font `var(--ctafs)`; radius 999px; shadow `0 8px 20px rgba(91,33,182,0.35)`. Nova avatar-large style (`novaAvBig`): 60×60, radius 24%, bg `#EDE9FE` + nova.png cover.

---

## 5. Screens

### 5.1 `capture` — "Capture choice" (`/learner/homework/new`, phase Capture)
Container: max-width 760px, centered, padding `var(--pad)`, column gap 14px.
- **H2** (`capTitle`, Fredoka 600 `var(--h2)` `#1F1B16`): Standard/Supported/Pre-Symbolic → **"How do you want to add your homework?"**; Low Verbal/Non-Verbal → **"Add your homework"**.
- **Options grid**: columns `1fr 1fr` (narrow) else `repeat(3,1fr)`; gap 12px. Option card (`data-el="card"`, `data-hit`): min-height 104px, column, centered, gap 5px, bg `#FFF`, border `1.5px solid #EFE8DF`, radius `var(--rad)`, padding 12px; emoji 30px; label 800/14px; sub 11.5px/600/`#6B6459`. Hover: `box-shadow:0 8px 22px rgba(31,27,22,0.10); border-color:#C4B5FD`.
  1. 📷 **"Take a photo"** / sub **"worksheet or textbook"** → `screen:"camera", cam:"ok"`
  2. 🖼️ **"From my gallery"** / **"photos already taken"** → `screen:"processing"`
  3. 📄 **"Upload a PDF"** / **"from files or drive"** → `screen:"processing"`
  4. ⌨️ **"Type my question"** / **"one question at a time"** → toast **"Typed entry opens → straight to subject check"**
  5. 🎙️ **"Say my question"** / **"AIVO writes it down"** → toast **"Voice capture: AIVO transcribes, you confirm"**
  6. ✍️ **"Handwrite it"** / **"stylus on screen"** → toast **"Handwriting canvas opens — stylus-ready"**
  - Low Verbal & Non-Verbal: subs are empty strings (icon+label only). Non-Verbal: only the first **3** options render.
- **Resume card** (`data-el="soft"`; always shown on capture): bg `#F5F3FF`, border `1.5px solid #DDD6FE`, radius 18px, padding 14px 16px; 📂 22px; title **"Fractions worksheet — saved yesterday"** (800/14px); sub **"2 of 5 done · 1 saved for later · with Nova"** (12.5px/600/`#6B6459`); button **"Resume"** (min-height 48, padding 0 18px, radius 999, bg `#7C3AED` hover `#6D28D9`, white 800 13.5px) → `screen:"resume"`.

### 5.2 `camera` / `camGlare` — "Camera" / "Camera — glare detected" (`/learner/homework/new/camera`)
Full-bleed dark viewfinder, bg `#101018`; NO phase bar.
- Mock worksheet (aria-hidden): width 72% (max 430px), aspect-ratio 0.77, bg `#FBF6EC`, radius 6px, rotate −1.5°, shadow `0 20px 60px rgba(0,0,0,0.5)`; skeleton lines `#D8CFC0` (heading) / `#E4DCCE` (body).
- **Glare state only**: white radial glare blob (top 14% / right 16%, 34%×26%, `radial-gradient(closest-side,rgba(255,255,255,0.95),transparent)`).
- Corner guides: 4 L-brackets 34×34, 4px borders, inset `7% 9%`, radius on outer corners 10px; color `camGuideC` = **`#4ADE80`** (ok) / **`#F59E0B`** (glare).
- Status pill (`role="status"`, top 16px centered, radius 999, padding 8px 16px, 13px/800):
  - ok: **"Looks clear — hold steady"** — bg `rgba(16,185,129,0.15)`, color `#4ADE80`
  - glare: **"⚠️ Glare on the page — tilt it away from the light"** — bg `#FFF7E6`, color `#8A5A00`
- Bottom bar (bg `#101018`, padding 14px 20px + safe-area):
  - **"Cancel"** (min-height 48, border `1.5px solid #3F3F50`, transparent, `#C9C9D6` 800/13px) → `screen:"capture"`
  - **Shutter** (`aria-label="Take photo"`): 72×72 circle, border `5px solid #FFFFFF`, halo `0 0 0 4px rgba(255,255,255,0.2)`; fill `#FFFFFF` (ok) / `#F59E0B` (glare). Action `camShoot`: `camPages+1`, go to `pages`, toast **"Page captured — sharp and readable ✓"**.
  - Page count: thumbnail 34×44 (radius 6, bg `#FBF6EC`, dark text) showing `camPages` (initial **2**) + word **"pages"** (`#C9C9D6` 800/13px).

### 5.3 `camDenied` — "Camera permission denied" (16a)
Centered card (`data-el="card"`): bg `#FFFFFF`, border `1px solid #EFE8DF`, radius `var(--rad)`, padding 30px 26px, max-width 420px, centered text.
- 📷 42px
- H2 (Fredoka 600 21px): **"AIVO can't use the camera yet"**
- Body (14px/600/`#6B6459`/1.55): **"The camera is turned off for AIVO in settings. A grown-up can turn it on — or you can add your homework another way."**
- Primary (`data-el="cta"`, solid `#7C3AED`, 48px, 800/14px): **"How to turn it on"** → toast **"Grown-up steps shown: Settings → AIVO → Camera → Allow"**
- Secondary (border `1.5px solid #E4DCD2`, `#5E5750`): **"Type or upload instead"** → `screen:"capture"`

### 5.4 `subLock` — "Locked by subscription" (16b, route `/learner/homework`)
Centered card, max-width 440px (same card styling as 5.3). NO phase bar; no tutor chip (phase 0).
- Icon: 📝 42px with 🔒 badge (26×26 circle, bg `#FFF`, border `1.5px solid #E4DCD2`, offset right −10 / bottom −6)
- H2 (Fredoka 600 21px): **"Homework Helper isn't in your plan yet"**
- Body: **"A grown-up on your account can turn it on. Your lessons with your tutors still work just like always."**
- Primary: **"Ask my grown-up"** → toast **"Note sent to your grown-up ✓ (same request pattern as locked tutors)"**
- Secondary: **"Back to my lessons"** → `W1 Learner Home & Tutor Discovery.dc.html`

### 5.5 `processing` / `offlineCap` — "Upload & processing" (15a) / "Offline capture" (15b)
Container max-width 640px. H2 `procTitle`: online **"Reading your pages…"**; offline **"Saved on your device"**.
Three page rows (`data-el="card"`: bg `#FFF`, border `1px solid #EFE8DF`, radius 16, padding 12px 14px):
- Thumb 38×50 (radius 6, bg `#FBF6EC`, border `1px solid #E7DFD4`, 12px/800/`#8A847C`) with "1"/"2"/"3"; name **"Page 1/2/3"** 800/13.5px; progress track 8px, radius 999, bg `#F0E9DF`.

| Page | Online bar | Online status | Offline bar | Offline status |
|---|---|---|---|---|
| 1 | 100% `#10B981` | "Read ✓" `#047857` | 100% `#10B981` | "Waiting" `#8A5A00` |
| 2 | 68% `#7C3AED` | "Reading…" `#5B21B6` | 0% `#F4D9A6` | "Waiting" `#8A5A00` |
| 3 | 0% `#E7DFD4` | "Waiting" `#989084` | 0% `#E7DFD4` | "Waiting" `#989084` |

**Offline only** (`procOffline`):
- Banner (`data-el="soft"`, bg `#FFF7E6`, border `1.5px solid #F4D9A6`, radius 14, padding 11px 14px, 13px/700/`#8A5A00`): **"📴 You're offline. Your 3 pages are saved on this device and will upload when you're back online. You can keep capturing."**
- Button **"＋ Add more pages"** (48px, border `1.5px solid #E4DCD2`, `#5E5750`) → `screen:"capture"`
- Header session chip shows **"📴 Offline"** (see 4.1).

### 5.6 `pages` — "Multi-page review" (3)
Container max-width 760px. Heading row: H2 **"Your pages"** + note **"Check they're readable before Nova reads them"** (12.5px/700/`#6B6459`).
Grid: `1fr 1fr` (narrow) else `repeat(4,1fr)`; gap 12px.
**Page cards** ×3 (`data-el="card"`: bg `#FFF`, border `1px solid #EFE8DF`, radius 16, padding 10px):
- Thumbnail: aspect 0.77, radius 10, bg `#FBF6EC`, border `1px solid #E7DFD4`, skeleton lines `#D8CFC0`/`#E4DCCE`; badge top-left **"Page 1/2/3"** (bg `#1A1A2E`, white, 11px/800, pill).
- **Page 2 only**: blur overlay `backdrop-filter:blur(2px)` + `rgba(251,246,236,0.35)` with centered pill **"Blurry — retake?"** (bg `#FFF7E6`, border `1.5px solid #F4D9A6`, `#8A5A00`, 11px/800).
- Toolbar (buttons 40×40, radius 11, border `1.5px solid #E4DCD2`, bg `#FFF`, 13px, `#5E5750`):
  - "←" `aria-label="Move page earlier"` → toast **"Page N moved earlier"**
  - "⟳" `aria-label="Rotate"` → toast **"Page N rotated"**
  - "⛶" `aria-label="Crop"` → toast **"Crop handles open on page N"**
  - "📷" `aria-label="Retake"` → `screen:"camera"`
  - "🗑" `aria-label="Remove page"` → toast **"Page N removed (undo available)"**
  - "→" `aria-label="Move page later"` → toast **"Page N moved later"**
- **Add tile**: min-height 120px, border `2px dashed #DDD2C4`, radius 16, bg `#FDFBF8`, "＋" 24px + **"Add page"** (13px/800/`#8A847C`); hover border `#C4B5FD`, color `#5B21B6` → `screen:"camera"`.
- **CTA**: **"These look good →"** → `screen:"ocr"`.

### 5.7 `ocr` — "Reading check & subject" (4)
Container max-width 860px.
**Header card** (`data-el="card"`, radius `var(--rad)`, padding 16px 18px):
- Eyebrow: **"AIVO read your pages as"** (11.5px/800/uppercase/ls 0.05em/`#989084`)
- Editable title (`contentEditable`, `aria-label="Assignment title — editable"`, Fredoka 600 20px, border-bottom `2px dashed #DDD2C4`): **"Fractions Practice — Week 12"**
- Meta: **"5 questions found · 3 pages · reading confidence is high on 4 of 5"** (12px/700/`#6B6459`)
- Right column: subject chip — Nova avatar 26px + **"Math → Nova"** (13px/800/`#5B21B6`, pill bg `#EDE9FE`); link-button **"This isn't the right subject"** (12px/800/`#6D28D9`, underlined, min-height 44) → toast **"Subject picker opens — routes via the canonical tutor registry, e.g. Science → Spark"**

**Question rows** ×5 (`data-el="card"`: flex, gap 11px, bg `#FFF`, radius 14, padding 10px 13px; border `1.5px solid #EFE8DF`, or **`#F4D9A6`** for low-confidence rows): number chip 30×30 (radius 9, bg `#F1EBE2`, 12.5px/800/`#5E5750`); text (`data-el="prob"`, 14px/700/1.5):
1. **"Circle 1/2 of the 8 apples."**
2. **"Which is bigger: 2/3 or 3/4?"**
3. **"Maya ate 2/8 of a pizza. Leo ate 1/4. Who ate more?"**
4. **"2 4/5 + 1 2/5 = ?"** — low confidence: extra button **"🔍 Check this one"** (44px, border `1.5px solid #F4D9A6`, bg `#FFF7E6`, `#8A5A00`, 12px/800) → opens fix panel (`ocrFix:true`)
5. **"Draw a picture that shows 5/6."**
Every row also has **"Start with only this"** (44px pill, border `1.5px solid #E4DCD2`, `#5B4B8A`, 12px/800) → toast **"Session scoped to question N only"** then `screen:"plan"`.

**Fix panel** (when `ocrFix`; `data-el="soft"`, bg `#FFFBEB`, border `1.5px solid #FDE68A`, radius 18, padding 14px 16px):
- Label: **"QUESTION 4 — AIVO wasn't sure. Here's the original:"** (12px/800/`#8A5A00`)
- Source snippet (`aria-label="Source snippet"`, 170×44, bg `#FBF6EC`, border `1.5px solid #E7C87F`, font `'Caveat',cursive` italic 16px `#6B5B3E`): **"2⅘ + 1⅖ = ?"**
- Arrow "→" (`#8A5A00`)
- Editable corrected text (`contentEditable`, `aria-label="Corrected text — editable"`, border `1.5px solid #FDE68A`, radius 10, 14.5px/700): **"2 4/5 + 1 2/5 = ?"**
- Buttons: **"Looks right now"** (bg `#B45309`, white) and **"Skip this question"** (border `1.5px solid #FDE68A`, `#8A5A00`) — both set `ocrFix:false`.

**Footer buttons**: CTA **"Looks right — make my plan"** → `screen:"plan"`; secondary **"AIVO missed a question"** (48px, border `#E4DCD2`, `#5E5750`) → toast **"Tap the spot on your page where the missing question is — AIVO re-reads that region"**.

### 5.8 `ocrErr` — "Recognition error" (5)
Centered card max-width 440px (styling as 5.3). Tutor chip suppressed on this screen.
- Image: `apps/web/public/assets/cloud-coach.png`, height 70px, opacity 0.9, alt ""
- H2: **"I couldn't read those pages"**
- Body: **"The photos came through too dark. This happens! Let's try brighter light, or you can type the first question instead."**
- Primary: **"Retake photos"** → `screen:"camera"`
- Secondary: **"Type it instead"** → toast **"Typed entry opens with your pages kept as reference"**
- Footnote (12px/600/`#989084`): **"Your photos are saved — nothing is lost."**

### 5.9 `plan` — "Assignment plan" (6)
Container max-width 680px.
- Header: Nova avatar 60×60 + H2 **"Nova made you a plan"** + sub **"5 questions · we'll take it in pieces"** (13px/700/`#6B6459`)
- Chunk cards (`data-el="card"`, radius 16, padding 13px 15px; emoji 20px; title 800/14px; sub 12.5px/600/`#6B6459`; tag pill 11.5px/800/`#5B21B6` on `#EDE9FE`):
  1. 🍕 — **"Questions 1–2 · warm-up"** / **"Circling and comparing — you've done these before"** / tag **"Chunk 1"**
  2. 🫧 — **"Little break"** / **"Stretch, water, breathe — the plan waits"** / tag **"Break"**
  3. 🧠 — **"Questions 3–5 · the chewy ones"** / **"Pizza problem, mixed numbers, drawing"** / tag **"Chunk 2"**
- Honesty note (12.5px/700/`#989084`): **"No time estimate shown — AIVO hasn't seen you do these yet."**
- CTA **"Start with question 1"** → `screen:"work", chat:false, srcSheet:false`; secondary **"Save for later"** (48px) → toast **"Saved for later — it'll be on your home screen"** + `screen:"capture"`.

### 5.10 `work` — "One-problem workspace" (7) — route `/learner/homework/hw_205/q/3`
Three-region layout inside content area.

**A) Source panel** (left, ONLY when `wide` — Web 1440 or Tab landscape; `aria-label="Your worksheet"`): width 210px, border-right `1px solid #EDE7DF`, bg `#FCFAF7`, padding 14px 12px.
- Label **"My worksheet"** (10.5px/800/uppercase/ls 0.07em/`#989084`)
- Mini worksheet (aspect 0.77, bg `#FBF6EC`, border `#E7DFD4`) containing highlight box **"Q3 — you are here"** (22px tall, border `2px solid #7C3AED`, bg `rgba(124,58,237,0.08)`, 10px/800/`#5B21B6`)
- **"Page 2 of 3"** (11.5px/700/`#6B6459`)
- Problem list buttons (min-height 44, radius 11, 800/12px, full width; current: border `1.5px solid #7C3AED` bg `#EDE9FE`; others border `#EFE8DF` bg `#FFF`); label + right-aligned tag (10.5px/800):
  | label | tag | tag color |
  |---|---|---|
  | "Q1" | "Done" | `#047857` |
  | "Q2" | "Done ·2 tries" | `#047857` |
  | "Q3" | "Now" | `#5B21B6` (current) |
  | "Q4" | "Not seen" | `#989084` |
  | "Q5" | "For later" | `#8A5A00` |
  Click → toast **"Already here"** (Q3) or **"→ QN (state preserved per question)"**.

**B) Main column** (max-width 640px, padding `var(--pad)` with bottom 110px):
- Pre-Symbolic only — caregiver note (`data-el="soft"`, `role="note"`, bg `#F5F3FF`, border `1.5px solid #DDD6FE`, radius 16, 12.5px/700/`#5B21B6`): **"🤝 Caregiver-guided: you read the question aloud; your learner answers with the two big picture buttons. Hold ⚙️ to adjust cues and sounds."**
- Not-wide only (tab portrait / phone): button **"📄 See my worksheet"** (44px pill, border `#E4DCD2`, `#5E5750`, 12.5px/800) → opens bottom sheet (`srcSheet:true`).
- **Question card** (`data-el="card"`, radius `var(--rad)`, padding `var(--cardpad)`, purple top strip 5px `#7C3AED` at 0.85 opacity):
  - Eyebrow **"Question 3 of 5"** (11.5px/800/uppercase/`#7C3AED`); badge **"from your worksheet"** (11px/800/`#8A5A00` on `#FFF7E6` pill)
  - Read-aloud button "🔊" (44×44 circle, `aria-label="Read the question aloud"`): if `snd` ON → toast **"Sound is off — showing word-by-word highlight instead"**; else toast **"Reading aloud…"** + SpeechSynthesis utterance "Maya ate two eighths of a pizza. Leo ate one fourth. Who ate more?"
  - Problem text (`data-el="prob"`, Fredoka 600 `var(--h2)` lh 1.3): **"Maya ate 2/8 of a pizza. Leo ate 1/4. Who ate more?"**
  - Footer (12.5px/600/`#6B6459`): **"Adapted for easy reading · "** + link-button **"see the original"** (800/`#6D28D9` underline) → toast **"Original worksheet region shown with your question highlighted"**
- **Answers, standard variant** (`stdWork` — all profiles EXCEPT presym; `role="radiogroup"` `aria-label="Your answer"`): buttons min-height 54, radius 16, text-left, 800/14.5px; selected border `2px solid #7C3AED` bg `#EDE9FE` color `#5B21B6`; unselected border `#E4DCD2` bg `#FFF` color `#1F1B16`:
  1. **"Maya — 2/8 is more"** (`pick:0`)
  2. **"Leo — 1/4 is more"** (`pick:1`)
  3. **"They ate the same amount"** (`pick:2` — the correct answer). **Non-Verbal profile renders only the first 2 choices** (`slice(0, nonv?2:3)`).
- **Answers, Pre-Symbolic variant** (`presymWork`; `role="radiogroup"` `aria-label="Who ate more pizza?"`, grid 2×, gap 14):
  - Button A: 🍕🍕 (44px emoji) + **"Maya"**; Button B: 🍕 (52px emoji) + **"Leo"**. Both: min-height 160, radius 24, Fredoka 600 24px `#1F1B16`, bg `#FFF`, border `4px solid` (`#7C3AED` selected / `#E4DCD2` not).
  - Pick A → `pick:0`, toast **"Maya — two little slices. Let's count them together 💜"** + TTS "Maya". Pick B → `pick:1`, toast **"Leo — one big slice. Let's look at how big it is 💜"** + TTS "Leo".
  - Extra button: **"🔊 Hear it again"** (min-height 64, radius 20, border `2px solid #E4DCD2`, Fredoka 600 19px `#5E5750`) → same read-aloud behavior.
- **Tool chips, standard variant only** (48px pills, border `1.5px solid #E4DCD2`, `#5B4B8A`, 800/13px):
  - **"✏️ Scratchpad"** → `screen:"scratch"`
  - **"🔁 Show me differently"** → toast **"Nova swaps to a picture model — two pizzas, sliced"**
  - **"🎙️ Voice"** → toast **"Voice answer: say it, AIVO writes it"**
  - **"🅰️ AAC"** → toast **"AAC board opens: yes/no/more/help + math symbols"**
- **Hint card** (when `hintCard` — see §6 for ladder content): `data-el="soft"`, bg `#FFFBEB`, border `1.5px solid #FDE68A`, radius 18, padding 14px 16px. Header: **"HELP STEP {n} OF 7"** (11.5px/800/`#8A5A00`) + hint name (11px/700/`#B08A3E`); hint text 13.5px/600/1.55/`#713F12`. Buttons: `hintMoreLabel` (44px, border `#FDE68A`, bg `#FFF`, `#8A5A00`) = **"Next help step"** (n<7) or **"That's every hint — let's review together"** (n≥7 → opens chat); **"I'll try now"** (bg `#B45309`, white) → closes hint card.
- **Feedback banner** (when `fb` non-empty; `role="status"`, `data-el="soft"`, radius 16, padding 12px 14px) — see §7.

**C) Sticky action bar** (bottom of main column): bg `rgba(250,247,244,0.94)`, `backdrop-filter:blur(6px)`, border-top `1px solid #EDE7DF`, padding 10px 16px + safe-area.
- Standard variant only:
  - CTA **"Check my thinking"** → if `pick===-1` toast **"Pick an answer first — any try counts 💛"**; else `fb = pick===2 ? "ok" : "retry"`
  - **"💡 Help me start"** (48px, border `1.5px solid #FDE68A`, bg `#FFFBEB`, `#8A5A00`) → `hintCard:true, hint:max(hint,1)`
  - **"💬 Ask Nova"** (48px, border `1.5px solid #DDD6FE`, bg `#F5F3FF`, `#5B21B6`) → `chat:true`
- Always (right-aligned): **"🫧"** break button (48px, border `1.5px solid #BFE3E8`, bg `#EBF7F8`, `#0E7490`) → `screen:"break"`; exit button (48px, border `#E4DCD2`, `#5E5750`) labeled **"Exit"** (narrow) / **"Save & exit"** (otherwise) → `screen:"saveExit"`.

**D) Chat panel** (right aside, when `chat` && work; `aria-label="Nova chat"`): width 270px, border-left `1px solid #EDE7DF`, bg `#FFF`.
- Header: Nova avatar 26 + **"Nova"** (800/13.5px) + context chip **"about Question 3"** (11px/700/`#5B21B6` on `#EDE9FE`); close "✕" (38×38 circle, `aria-label="Back to my work"`) → `chat:false`.
- Context chips row: **"Hint 2 used"** (10.5px/800/`#8A5A00` on `#FFF7E6`), **"1 attempt so far"** (`#0E7490` on `#ECFEFF`).
- Messages (verbatim, in order; learner bubbles right-aligned bg `#7C3AED` white, radius `16 16 4 16`, max-width 85%; Nova bubbles left bg `#F5F2EE`, radius `16 16 16 4`, max-width 88%; both 12.5px/600/1.5):
  1. Nova: **"I see you're on question 3 — Maya's 2/8 vs Leo's 1/4. You've used 2 hints and made 1 try. Want to talk through your try?"**
  2. Learner: **"i said maya because 2 is bigger than 1"**
  3. Nova: **"That's a really common idea! You compared the TOP numbers. But the bottom number tells us how big each slice is. Which pizza has smaller slices — the one cut into 8, or into 4?"**
  4. Learner: **"the 8 one"**
  5. Nova: **"Yes! So Maya has 2 small slices, Leo has 1 big one. Try renaming Leo's 1/4 in eighths — your hint 5 shows how. I won't tell you the answer, but you're one step away. 💪"**
- Composer: input `aria-label="Message Nova"`, placeholder **"Ask about question 3…"** (border `1.5px solid #E4DCD2`, radius 999, 12.5px/600); send button "➤" (44×44 circle, bg `#7C3AED`, `aria-label="Send"`) → toast **"Nova replies about question 3 — context stays attached"**.

**E) Worksheet bottom sheet** (when `srcSheet` && work; `role="dialog"` `aria-label="Your worksheet"`): anchored bottom, radius `22px 22px 0 0`, bg `#FFF`, shadow `0 -12px 40px rgba(26,26,46,0.25)`, max-height 72%, drag handle 44×5 `#E4DCD2`.
- Header: **"My worksheet · page 2 of 3"** (12px/800/uppercase/`#989084`) + close "✕" (40×40, `aria-label="Close"`) → `srcSheet:false`.
- Scrollable worksheet mock (bg `#FBF6EC`, border `#E7DFD4`) with highlight **"Q3 — you are here"** (30px, border `2px solid #7C3AED`, bg `rgba(124,58,237,0.08)`, 11.5px/800/`#5B21B6`).

### 5.11 `work` + hintCard — "Hint ladder" (8)
Same as 5.10 with hint card visible, `hint` starts at 1 via rail. Full ladder in §6.

### 5.12 `work` + chat — "Contextual chat" (9)
Same as 5.10 with chat panel open (content above in 5.10-D).

### 5.13 `scratch` — "Scratchpad" (10) — route `/learner/homework/hw_205/q/3/scratchpad`
- Header row: H2 **"Scratchpad — Question 3"** (Fredoka 600 20px); note **"stylus · finger · keyboard"** (12px/700/`#6B6459`); right button **"Done — back to my question"** (48px, bg `#7C3AED`, white, 800/13.5px) → `screen:"work"`.
- Canvas card (`data-el="card"`, flex 1): bg `#FFFDF8`, border `1.5px solid #E7DFD4`, radius 20, dot grid `radial-gradient(#E3DACB 1px, transparent 1px)` size 22×22px.
  - `<canvas>` 1480×820, `aria-label="Scratchpad drawing area"`, `touch-action:none`, crosshair cursor. Drawing: pointer events; stroke `#5B21B6`, round caps/joins; pen width 6; eraser width 48 via `destination-out`; coordinates scaled from client rect to canvas size.
  - Caption (bottom-left, 11.5px/700/`#989084`): **"Auto-saves with your answer · never graded"**
- Tools: **"✏️ Pen"** / **"◻ Eraser"** (48px pills, `aria-pressed`; active border `1.5px solid #7C3AED` bg `#EDE9FE` `#5B21B6`; inactive border `#E4DCD2` bg `#FFF` `#5E5750`); **"Start fresh"** clears the canvas.

### 5.14 `break` — "Break" (11)
Full-area bg `linear-gradient(160deg,#EBF7F8,#F5F3FF)`; NO phase bar. Centered column (max-width 400, gap 16):
- Breathing circle 130×130, `radial-gradient(circle at 35% 30%,#FFFFFF,#BFE3E8)`, shadow `0 16px 40px rgba(14,116,144,0.25)` (aria-hidden)
- H2 (Fredoka 600 26px `#0E7490`): **"Taking a break"**
- Body (15px/600/`#155E75`/1.6): **"Your homework is saved exactly where you left it. Breathe in as the circle grows… out as it shrinks. No timer. No rush."**
- **"I'm ready to go back"** (min-height 52, bg `#0891B2`, white, Fredoka 600 16px) → `screen:"work"`; **"Stop for today"** (48px, border `1.5px solid #BFE3E8`, `#0E7490`) → `screen:"saveExit"`.

### 5.15 `saveExit` — "Save & exit" (12)
Centered card, max-width 430px (base card styling):
- 💾 40px
- H2 (Fredoka 600 22px `#047857`): **"Saved, exactly here ✓"**
- State pill (`data-el="soft"`, bg `#FAF7F2`, border `1px solid #F0E9DF`, radius 14, 13px/700/`#5E5750`): **"Fractions worksheet · Question 3 · 1 attempt · hint 2 open"**
- Body (13.5px/600/`#6B6459`): **"When you come back, you'll land right on question 3 with your scratchpad and hints just as you left them."**
- **"See the resume screen"** (48px, border `#E4DCD2`, `#5E5750`) → `screen:"resume"`; CTA **"Back to home"** (48px, bg `#7C3AED`) → `W1 Learner Home & Tutor Discovery.dc.html`.

### 5.16 `resume` — "Resume" (13) — route `/learner/homework/hw_205`
Centered card, max-width 480px, border `1.5px solid #DDD6FE`, radius `var(--rad)`, padding 26px, shadow `0 10px 30px rgba(124,58,237,0.12)`:
- Nova avatar 60×60 + **"Welcome back!"** (Fredoka 600 20px) + **"Fractions worksheet · saved 2 hours ago"** (13px/700/`#6B6459`)
- Segmented progress (`aria-label="Progress: 2 done, 1 in progress, 2 to go"`): 5 equal bars, 9px, radius 999 — `#10B981`, `#10B981`, `#7C3AED`, `#E7DFD4`, `#E7DFD4`
- Text (13.5px/700/`#5E5750`): **"You were on question 3 with hint 2 open. Questions 1–2 are done. Question 5 is saved for later."** ("question 3" is bold `<b>`)
- CTA **"Continue question 3"** (min-height 52, gradient, Fredoka 600 16px) → `screen:"work"`; **"See my plan"** (48px) → `screen:"plan"`.

### 5.17 `done` — "Completion summary" (14) — route `/learner/homework/hw_205/summary`
Container max-width 640px.
- Header: Nova avatar 60 + H2 **"Today's session"** + sub **"Honest count — only what really happened"**
- Status rows ×5 (`data-el="card"`, radius 14, padding 11px 14px; number chip 28×28 radius 8 bg `#F1EBE2`; text 13px/700 ellipsized; tag pill 11px/800):
  | # | text | tag | tag color / bg / border |
  |---|---|---|---|
  | 1 | "Circle 1/2 of the 8 apples." | **"Completed"** | `#047857` / `#ECFDF5` / `#A7F3D0` |
  | 2 | "Which is bigger: 2/3 or 3/4?" | **"Completed with help"** | `#5B21B6` / `#F5F3FF` / `#DDD6FE` |
  | 3 | "Maya ate 2/8… who ate more?" | **"Attempted"** | `#0E7490` / `#ECFEFF` / `#A5F3FC` |
  | 4 | "2 4/5 + 1 2/5 = ?" | **"Viewed"** | `#8A847C` / `#F5F2EE` / `#E4DCD2` |
  | 5 | "Draw a picture of 5/6." | **"Saved for later"** | `#8A5A00` / `#FFF7E6` / `#F4D9A6` |
- Noticing card (`data-el="soft"`, bg `#ECFDF5`, border `1.5px solid #A7F3D0`, radius 18, 13.5px/700/`#065F46`/1.55): **"🌟 What Nova noticed: you turned 1/4 into 2/8 all by yourself on question 3 — that's the whole idea of common denominators. Question 2 took two tries and you stayed with it."**
- Reflection card (`data-el="card"`, radius 18):
  - **"How did that feel?"** (800/14px) — radiogroup `aria-label="How did that feel?"`: emoji buttons 😀 🙂 😐 😮‍💨, 52×52, radius 14, font 22px; selected border `2px solid #7C3AED` bg `#EDE9FE`; single-select (`feel` index).
  - **"Which part was hardest?"** (800/14px) — multi-select toggle chips (`aria-pressed`, 44px pills, 12.5px/800; selected border `#7C3AED` bg `#EDE9FE` `#5B21B6`): **"Reading the questions"**, **"The pizza one"**, **"Staying focused"**, **"Nothing really"** (toggled in `hard` map).
- Footer buttons:
  - CTA **"Finish the 2 left"** → toast **"→ question 4 (viewed, not yet attempted)"** + `screen:"work"`
  - **"Finish session"** (48px) → toast **"Session closed honestly: 2 completed, 1 attempted, 1 viewed, 1 saved. Home shows the real count."**
  - **"Keep practicing with Nova"** (48px, border `1.5px solid #DDD6FE`, bg `#F5F3FF`, `#5B21B6`) → `W2 Tutor Workspaces.dc.html`

---

## 6. Hint ladder (state machine)

State: `hint` (0–7), `hintCard` (bool). Opened by "💡 Help me start" (sets `hint:max(hint,1)`) or rail item 8 (`hint:1`). Displayed step `hintN = max(hint,1)`. Header renders **"HELP STEP {hintN} OF 7"**. "Next help step" increments; at step 7 the button reads **"That's every hint — let's review together"** and opens chat instead. "I'll try now" closes the card (progress retained). Feedback "retry" path deep-links to hint 5.

| # | Name | Text |
|---|---|---|
| 1 | "Read it together" | "Maya ate 2/8. Leo ate 1/4. The question asks WHO ATE MORE." |
| 2 | "What do we know?" | "We know both pizzas are the same size. Maya's share: 2/8. Leo's: 1/4." |
| 3 | "What is it asking?" | "It wants a comparison — which fraction is the bigger share?" |
| 4 | "See it as a picture" | "Imagine both pizzas cut up: one into 8 slices (take 2), one into 4 slices (take 1)." |
| 5 | "Try the first step" | "Can you rename 1/4 in eighths? How many eighths make a quarter?" |
| 6 | "A similar example" | "1/2 vs 2/4: rename 1/2 as 2/4 — they match! Same trick works here." |
| 7 | "Review together" | "Show me your answer and I'll look at your thinking with you — not just the result." |

## 7. Answer-check feedback rules

`onCheckWork`: no selection (`pick===-1`) → toast **"Pick an answer first — any try counts 💛"**. Correct answer is index 2 ("They ate the same amount") → `fb:"ok"`; any other pick → `fb:"retry"`.

| | fb = "ok" | fb = "retry" |
|---|---|---|
| Icon | 🌟 | 💭 |
| Title (800/14px) | "You found it — they're equal!" | "Good try — let's look together" |
| Body (13px/600/1.5) | "2/8 and 1/4 are the same amount: you renamed the quarter as eighths. That skill is called finding common denominators." | "You compared the top numbers. The bottoms matter too — slice size! Hint 5 shows the renaming trick." |
| Banner colors | bg `#ECFDF5`, border `1.5px solid #A7F3D0`, text `#065F46` | bg `#FFFBEB`, border `1.5px solid #FDE68A`, text `#713F12` |
| Button | "Next question" (bg `#047857`) → clears fb+pick, `screen:"done"` | "Open hint 5" (bg `#B45309`) → clears fb, `hintCard:true, hint:5` |
Button base: min-height 46, radius 999, white, 800/12.5px.

## 8. JS state model (defaults)

```
screen:"capture", dev:"web1440", lv:"std", cam:"ok", hint:0, hintCard:false,
pick:-1, fb:"", chat:false, srcSheet:false, padTool:"pen", ocrFix:false,
feel:-1, hard:{}, hc:false, rm:false, ht:false, dys:false, snd:false,
toast:"", canvasW:1100, camPages:2
```
Other rules: toast auto-clears after 3200ms; `camShoot` increments `camPages`; `goWork` resets `chat:false, srcSheet:false`; entering camera from capture sets `cam:"ok"`; scratchpad clear iterates all `canvas[data-pad="1"]`; `canvasW = main.clientWidth − 60` on mount/resize.

---

## 9. Responsive behavior (device widths)

| Device | Frame | Differences |
|---|---|---|
| Web 1440 (1440×900) | radius 14, browser chrome bar with `aivo.app{route}` URL | `wide`: work screen shows left source panel (210px); no "See my worksheet" button. Capture/pages grids 3-col / 4-col. `--pad` 24px. Exit label "Save & exit". |
| Tab landscape (1194×834) | radius 14, no browser bar, no status bar | Same as web except no browser chrome (still `wide` → source panel shows). |
| Tab portrait (834×1100) | radius 14 | NOT wide: source panel hidden; **"📄 See my worksheet"** button + bottom-sheet dialog instead. Grids remain 3-col/4-col (not narrow). |
| Phone 390 (390×844) | radius 34, iOS status bar "9:41" | `narrow`: `--pad`/`--cardpad` 14px; capture grid `1fr 1fr`; pages grid `1fr 1fr`; exit label **"Exit"**; source panel hidden → bottom sheet pattern; sticky bar wraps. |

The chat panel (270px) and hint card render on all widths; safe-area insets applied to camera bottom bar and sticky action bar.

## 10. Support-profile differences (exact)

| Aspect | Standard | Supported | Low Verbal | Non-Verbal | Pre-Symbolic |
|---|---|---|---|---|---|
| `--rad` | 20px | **24px** | **24px** | 20px | 20px |
| `--h2` | 20px | **23px** | **23px** | 20px | 20px |
| `--ctah` | 52px | **60px** | **60px** | **60px** | 52px |
| `--ctafs` | 15.5px | **17.5px** | **17.5px** | 15.5px | 15.5px |
| Capture title | "How do you want to add your homework?" | same | **"Add your homework"** | **"Add your homework"** | "How do you want to add your homework?" |
| Capture option subtitles | shown | shown | **hidden** | **hidden** | shown |
| Capture options count | 6 | 6 | 6 | **3** (Take a photo / From my gallery / Upload a PDF) | 6 |
| Work answer choices | 3 | 3 | 3 | **2** (drops "They ate the same amount") | **2 giant picture buttons** (🍕🍕 Maya / 🍕 Leo, 160px, border 4px) |
| Work extras | tool chips + Check/Help/Ask bar | same | same | same | **Caregiver-guided note; "🔊 Hear it again" button; NO tool chips, NO "Check my thinking"/"Help me start"/"Ask Nova" (only 🫧 break + exit in bar); picks trigger toast + single-word TTS ("Maya"/"Leo")** |

(`stdWork` gates apply to every profile except presym; `presymWork` gates apply only to presym.)

## 11. Age bands / register / locales

- **No age-band selector exists in this file.** The register is a single, fixed child-facing voice using "grown-up" phrasing throughout ("A grown-up can turn it on", "Ask my grown-up"). Age-band/register variation is out of scope for W3.
- **No locale switcher**; all copy is English only.

## 12. Assets referenced

- `apps/web/public/assets/aivo-logo-purple.png` — rail logo (alt "AIVO Learning")
- `apps/web/public/assets/cloud-coach.png` — recognition-error illustration (70px, opacity 0.9)
- `packages/brand/assets/tutors/nova.png` — Nova avatar (26px chip / 60px large; radius 24%; bg `#EDE9FE`)
- Design-system CSS/JS under `_ds/aivo-learning-design-system-ef9c60ee-de58-41ce-9a36-c83b828bd0aa/`
- Google Fonts: Fredoka, Nunito, Inter (Caveat used but unloaded)

## 13. Complete toast catalog

1. "Typed entry opens → straight to subject check"
2. "Voice capture: AIVO transcribes, you confirm"
3. "Handwriting canvas opens — stylus-ready"
4. "Page captured — sharp and readable ✓"
5. "Grown-up steps shown: Settings → AIVO → Camera → Allow"
6. "Note sent to your grown-up ✓ (same request pattern as locked tutors)"
7. "Page N moved earlier" / "Page N moved later" / "Page N rotated" / "Crop handles open on page N" / "Page N removed (undo available)"
8. "Subject picker opens — routes via the canonical tutor registry, e.g. Science → Spark"
9. "Session scoped to question N only"
10. "Tap the spot on your page where the missing question is — AIVO re-reads that region"
11. "Typed entry opens with your pages kept as reference"
12. "Saved for later — it'll be on your home screen"
13. "Already here" / "→ QN (state preserved per question)"
14. "Reading aloud…" / "Sound is off — showing word-by-word highlight instead"
15. "Original worksheet region shown with your question highlighted"
16. "Nova swaps to a picture model — two pizzas, sliced"
17. "Voice answer: say it, AIVO writes it"
18. "AAC board opens: yes/no/more/help + math symbols"
19. "Pick an answer first — any try counts 💛"
20. "Nova replies about question 3 — context stays attached"
21. "Maya — two little slices. Let's count them together 💜" / "Leo — one big slice. Let's look at how big it is 💜"
22. "→ question 4 (viewed, not yet attempted)"
23. "Session closed honestly: 2 completed, 1 attempted, 1 viewed, 1 saved. Home shows the real count."
24. "All audio off — captions and visuals only" / "Audio back on"

## 14. Color reference (all hex values used)

Purples: `#7C3AED` (primary), `#6D28D9`, `#5B21B6`, `#4C1D95` (HC CTA), `#5B4B8A`, `#EDE9FE`, `#DDD6FE`, `#F5F3FF`, `#C4B5FD`, `rgba(124,58,237,0.08/.12)`, shadow `rgba(91,33,182,0.35)`.
Greens: `#10B981`, `#047857`, `#065F46`, `#ECFDF5`, `#A7F3D0`, `#4ADE80`, `rgba(16,185,129,0.15)`, `#86EFAC`.
Ambers: `#F59E0B`, `#B45309`, `#8A5A00`, `#B08A3E`, `#713F12`, `#FFF7E6`, `#FFFBEB`, `#FDE68A`, `#F4D9A6`, `#E7C87F`, `#6B5B3E`.
Teals/cyans: `#0E7490`, `#0891B2`, `#155E75`, `#EBF7F8`, `#ECFEFF`, `#A5F3FC`, `#BFE3E8`.
Warm neutrals (app): `#FAF7F4`, `#FCFAF7`, `#FDFBF8`, `#FFFDF8`, `#FBF6EC`, `#F5F2EE`, `#FAF7F2`, `#F1EBE2`, `#F0E9DF`, `#EFE8DF`, `#EDE7DF`, `#E7DFD4`, `#E4DCD2`, `#DDD2C4`, `#D8CFC0`, `#E4DCCE`, `#E3DACB`, `#F0E9DF`, `#EFEAE4`, `#F8F4EF`.
Text neutrals: `#1F1B16` (ink), `#5E5750`, `#6B6459`, `#8A847C`, `#989084`.
Cool neutrals (rail/stage): `#EEF1F6`, `#FFFFFF`, `#F1F5F9`, `#E2E8F0`, `#94A3B8`, `#64748B`, `#475569`, `#334155`, `#F5F3FF`.
Dark: `#101018` (camera), `#1A1A2E` (toast/badges), `#3F3F50`, `#C9C9D6`.
Misc: `#E11D48` (hit-target QA outline), `#FCA5A5`/`#FDE68A`/`#86EFAC` (traffic lights), scratch ink `#5B21B6`.

## 15. Typography reference

- **Fredoka** 600: all H2s/screen titles (16–26px), CTA labels, problem text, presym buttons.
- **Nunito**: default body inside app frames (weights 600–800 used heavily; 800 for buttons/labels).
- **Inter**: prototype shell (rail, meta row).
- Monospace (`ui-monospace`): route pill and browser URL.
- Weight conventions: 800 = buttons/labels/chips; 700 = secondary text; 600 = body.
