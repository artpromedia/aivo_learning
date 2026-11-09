# W2 — Tutor Workspaces: Implementation Spec

Source: `design_handoff_aivo_redesign/W2 Tutor Workspaces.dc.html` (single-file interactive prototype: control rail + inline CSS + inline JS state in a `DCLogic` component). Preview canvas default: 1500×940.

This spec is exhaustive and verbatim. All copy strings are quoted exactly as in the source (including em dashes, middle dots, curly quotes, emoji, and ellipsis characters). All colors are hex from the source.

---

## 0. Global anatomy

The prototype page has two zones:

1. **Left control rail** (design-review chrome, 264px, white `#FFFFFF`, right border `1px solid #E2E8F0`) — selects which screen/state combo renders. Not part of the shipped product; it enumerates every state.
2. **Main preview area** (background `#EEF1F6`) — renders one simulated device frame containing the actual W2 screen, scaled to fit (`scale = min(1, mainWidth-60 / deviceWidth)`).

### Head assets / dependencies
- `./support.js`, `./image-slot.js`
- Design system: `_ds/aivo-learning-design-system-ef9c60ee-de58-41ce-9a36-c83b828bd0aa/colors_and_type.css`, `.../styles.css`, `.../_ds_bundle.js`
- Google Fonts: `Fredoka` (400/500/600/700), `Nunito` (400/600/700/800), `Inter` (400/500/600/700), `JetBrains Mono` (400/600)

### Global CSS
- `body { margin:0; background:#EEF1F6; font-family:'Nunito',system-ui,sans-serif; color:#1F1B16 }`
- Links: `a { color:#6D28D9 }`, hover `#5B21B6`
- `button:focus-visible { outline:3px solid #7C3AED; outline-offset:2px }`
- Keyframes: `shimmer` (skeleton sweep, used by class `.skel` — defined but **unused** in this file), `pulseTile` (scale 1 → 1.06 → 1, used by the Pre-Symbolic tile).
- QA attribute hooks (set on the screen root `div[data-el="screen"]`):
  - `[data-rm="1"] *` → `animation:none !important; transition:none !important` (Reduced motion)
  - `[data-hc="1"] [data-el="card"]` → `border:2px solid #1F1B16 !important; box-shadow:none !important; background:#FFFFFF !important` (High contrast); `[data-el="soft"]` → `background:#FFFFFF !important; border:2px solid #1F1B16 !important`; `[data-el="cta"]` → `background:#4C1D95 !important; box-shadow:none !important; text-decoration:underline`
  - `[data-ht="1"] [data-hit="1"]` → `outline:2px dashed #E11D48 !important; outline-offset:2px` (48px hit-target audit overlay; every interactive control in the screen carries `data-hit="1"`)

### Typography roles
- Display/headers & tutor names & CTAs: `'Fredoka',sans-serif`, weight 600
- Body inside device: `Nunito` (inherited from body)
- Control rail / preview chrome: `'Inter',system-ui,sans-serif`
- Code: `'JetBrains Mono',monospace`

---

## 1. Control rail — every option and its state key

Rail header: logo image `apps/web/public/assets/aivo-logo-purple.png` (alt `"AIVO Learning"`, height 24px) + caption (12px/600 `#64748B`):
> "W2 — Adaptive lesson shell · 14 tutor workbenches"

Rail footer (11px `#94A3B8`):
> "≈70% shared shell grammar, 30% per-tutor workbench. Sample task data."

Section headers (10.5px, 700, letter-spacing 0.08em, uppercase, `#94A3B8`): `Tutor workbench`, `Stage`, `Device`, `Support profile`, `Age register`, `Session state`, `Accessibility QA`.

Chip style (all rail chips): selected `border:1.5px solid #7C3AED; background:#EDE9FE; color:#5B21B6`; unselected `border:1.5px solid #E2E8F0; background:#FFFFFF; color:#475569`; 700, 12px, radius 999px, padding 6px 11px. Tutor buttons use radius 10px, padding 7px 9px, color `#334155` unselected, plus a 9px dot in the tutor's color; hover `border-color:#C4B5FD`. Selecting a tutor resets `fb:"", hint:0, supportOpen:false`.

### 1.1 Tutor workbench (state key `tut`) — 14 options, 2-column grid
| Label | key | color `tutC` | bg `tutBg` | subject | promise line |
|---|---|---|---|---|---|
| Nova | `nova` | `#7C3AED` | `#EDE9FE` | "Mathematics" | "Let's make numbers make sense." |
| Sage | `sage` | `#10B981` | `#D1FAE5` | "Reading & Writing" | "Stories and words, together." |
| Spark | `spark` | `#F59E0B` | `#FEF3C7` | "Science" | "Wonder, test, discover." |
| Chrono | `chrono` | `#6366F1` | `#E0E7FF` | "Social Studies" | "Travel through time with me." |
| Pixel | `pixel` | `#06B6D4` | `#CFFAFE` | "Coding" | "Build things that think." |
| Echo | `echo` | `#EC4899` | `#FCE7F3` | "Speech" | "Find your voice." |
| Harmony | `harmony` | `#8B5CF6` | `#EDE9FE` | "Social-Emotional" | "Big feelings are okay here." |
| Atlas | `atlas` | `#14B8A6` | `#CCFBF1` | "Geography & Cultures" | "Explore our world." |
| Cadence | `cadence` | `#D946EF` | `#FAE8FF` | "Music & Rhythm" | "Feel the beat." |
| Vigor | `vigor` | `#22C55E` | `#DCFCE7` | "PE & Health" | "Move and feel strong." |
| Lingua | `lingua` | `#0EA5E9` | `#E0F2FE` | "World Languages" | "Say hello in new ways." |
| Forge | `forge` | `#EF4444` | `#FEE2E2` | "Engineering" | "Design it, build it, fix it." |
| Compass | `compass` | `#F97316` | `#FFEDD5` | "Life Skills" | "Plan it out, step by step." |
| Muse | `muse` | `#A855F7` | `#F3E8FF` | "Art" | "Make something only you can make." |

Avatar asset per tutor: `packages/brand/assets/tutors/{key}.png` (rendered as 46×46 rounded-24% tile on `tutBg`; 72×72 on the Pre-Symbolic screen).

### 1.2 Stage (state key `stage`, 0–5; default `3`)
Stage names: `["Get Ready", "Learn", "Try Together", "Practice", "Show What You Know", "Reflect"]`.
Rail chip labels are `"{n} {firstWord}"`: `1 Get`, `2 Learn`, `3 Try`, `4 Practice`, `5 Show`, `6 Reflect`.

### 1.3 Device (state key `dev`; default `web1440`)
| Chip label | key | w×h | kind |
|---|---|---|---|
| `Web 1440` | `web1440` | 1440×900 | `web` |
| `Tab landscape` | `tabL` | 1194×834 | `tab` |
| `Tab portrait` | `tabP` | 834×1100 | `tab` |
| `Phone 390` | `ph390` | 390×844 | `ph` |

`narrow = width < 700` → true only for Phone 390.

### 1.4 Support profile (state key `lv`; default `std`)
Chips: `Standard`(`std`), `Supported`(`supported`), `Low Verbal`(`lowverbal`), `Non-Verbal`(`nonverbal`), `Pre-Symbolic`(`presym`).

### 1.5 Age register (state key `age`; default `mid`)
Chips: `Early (K–5)`(`early`), `Middle (6–8)`(`mid`), `High school`(`hs`).

### 1.6 Session state (state key `sess`; default `saved`)
Chip labels (leading icon glyph stripped): `Saved`, `Saving…`, `Offline`, `Reconnecting`, `Resumed`, `Complete` — keys `saved`, `saving`, `offline`, `reconnecting`, `resumed`, `complete`.

### 1.7 Accessibility QA (toggles `hc`, `rm`, `ht`; all default false)
Chips: `High contrast`, `Reduced motion`, `48px hit targets` (behavior in §0 Global CSS).

---

## 2. Preview breadcrumb + device chrome (outside the screen)

Above the device frame (12.5px `#64748B`, flex row):
- `{{screenLabel}}` (700, `#334155`) = `"{TutorName} — {Subject}"`, plus `" · Pre-Symbolic"` suffix when `lv === presym`. E.g. "Nova — Mathematics".
- `·` `{{devLabel}}` = `"{Device label} · {w}×{h}"` e.g. "Web 1440 · 1440×900".
- `·` `{{lvLabel}}` = `"{Profile} profile"` e.g. "Standard profile".
- Right pill (monospace, 11px, white bg, border `#E2E8F0`): `{{routeLine}}` = **`/learner/lesson/run_483?tutor={tut}`**.

Device frame (`innerStyle`): exact device w×h, `background:#FAF7F4`, radius **34px on phone, 14px otherwise**, `box-shadow:0 24px 60px rgba(26,26,46,0.16)`, border `1px solid #E2E8F0`, column flex, scaled by `transform:scale(scale)`.

- **Web chrome** (kind=web only): 40px bar, white, bottom border `#EDE7DF`; traffic lights `#FCA5A5`/`#FDE68A`/`#86EFAC` (10px circles); centered URL pill (bg `#F5F2EE`, radius 999, 11.5px monospace `#8A847C`): `aivo.app/learner/lesson/run_483?tutor={tut}`.
- **Phone status bar** (kind=ph only): height 26px, `background:#FAF7F4`, space-between padding 0 16px, text 11px/700 `#5E5750`: left `9:41`, right `𝗹𝗹𝗹 ▮` (aria-hidden).

Screen root: `div[data-el="screen"]` with `data-rm/hc/ht` = "1"/"0", `background:#FAF7F4`, and CSS custom properties (see §5 for values):
`--rad`, `--pad`, `--cardpad`, `--h2`, `--sub`, `--ctah`, `--ctafs`.

---

## 3. Screen A — Pre-Symbolic cause-and-effect screen (`lv === presym`)

Replaces the entire lesson shell (`isShell` false). Layout: column, `padding:24px`, `gap:18px`, bg `#FAF7F4`.

1. **Header row**: 72×72 tutor avatar tile (radius 24%, `tutBg` + `packages/brand/assets/tutors/{tut}.png` cover); tutor name in Fredoka 600 26px `#1F1B16`; right-aligned 64×64 circular button `🔊` (aria-label `"Hear it"`, border `2px solid #E4DCD2`, white, font-size 26px) → same read-aloud action as §4.4 (toast `"Reading aloud: {task prompt}"` + speechSynthesis of the full prompt).
2. **Giant cause-effect tile** (button, `flex:1; min-height:200px`): border `4px solid {tutC}`, radius 32px, `background:linear-gradient(150deg,#7C3AED,#6D28D9)`, `box-shadow:0 14px 34px rgba(91,33,182,0.35)`, animation `pulseTile 3s ease-in-out infinite` (suppressed when Reduced motion), active state `transform:scale(0.98)`. Contents: emoji at 110px + word in Fredoka 600 34px `#FFFFFF`. aria-label = `"Tap for {word}"`. Tap → toast `"{word}! {TutorName} responds with sound + light"` (e.g. "More!! Nova responds with sound + light") + speechSynthesis speaks the word.
   Per-tutor emoji/word (`PRE` map): nova `🔵`/"More!", sage `📖`/"Story", spark `💧`/"Splash", chrono `🕰️`/"Tick", pixel `🤖`/"Beep", echo `🎵`/"Sound", harmony `💜`/"Warm", atlas `🌍`/"World", cadence `🥁`/"Boom", vigor `🏃`/"Go", lingua `👋`/"Hola", forge `⚙️`/"Turn", compass `⭐`/"Next", muse `🎨`/"Color".
3. **Two bottom buttons** (row, gap 16, each `flex:1; min-height:92px; radius 24px`, column layout, 800 weight, 18px, icon 30px):
   - `🖐️` "Help" — border `2.5px solid #F4D9A6`, bg `#FFF7E6`, color `#8A5A00` → toast `"Help: caregiver notified + AAC help board opens"`.
   - `🫧` "Break" — border `2.5px solid #BFE3E8`, bg `#EBF7F8`, color `#0E7490` → toast `"Break started — the lesson waits, no penalty"`.

No stage rail, no session pill, no CTA, no support FAB on this screen.

---

## 4. Screen B — Shared lesson shell (`lv !== presym`), all 14 workbenches

Vertical order inside the screen: **[Shell header] → [Session banner?] → [row: Stage side-rail? | content column | Support panel?] → [Support FAB / Support sheet overlays]**. The content column contains: [Stage top bar?] → scrollable lesson column (max-width 820px, centered, gap 14, padding `var(--pad)`) with [Prompt card] → [Workbench card] → [Check CTA row?] → [Feedback card?] → then, pinned below, [AAC toolbar?].

### 4.1 Shell header (white, bottom border `#EDE7DF`, padding 10px 16px, gap 12)
- Tutor avatar 46×46 (radius 24%, `tutBg` + avatar png).
- Tutor name: Fredoka 600 17px `#1F1B16`; subject pill: 10.5px/800/uppercase, letter-spacing 0.05em, color `tutC` on `tutBg`, radius 999, padding 3px 9px.
- Promise line (12px/600 `#6B6459`): shown only when **not narrow** (hidden on Phone 390).
- Right cluster: **session pill** (`role="status"`, 12px/800, radius 999, padding 5px 12px; colors per session state, §8) + **exit button**: label `"Save & exit"` (narrow: `"Exit"`), aria-label `"Save and exit"`, min-height 44px, radius 999, border `1.5px solid #E4DCD2`, white, 800/13px `#5E5750`, hover bg `#FAF7F2` → navigates to `W1 Learner Home & Tutor Discovery.dc.html`.

### 4.2 Session banner (only for offline/reconnecting/resumed/complete — see §8)
`role="status"`, margin `12px 18px 0`, radius 14, padding 9px 14px, 13px/700, colors per state.

### 4.3 Stage navigation
Two variants (mutually exclusive), plus none:
- **Side rail** (`roadSide` = (`web1440` or `tabL`) AND not `nonverbal`): `<nav aria-label="Lesson stages">`, width 172px, right border `#EDE7DF`, bg `#FCFAF7`, padding 14px 10px. Header: `"My lesson"` (10.5px/800/uppercase `#989084`). Six rows, each `aria-current="step"` when current: 24px circle (done: bg `#D1FAE5` text `#047857` mark `✓`; current: bg `#7C3AED` text `#FFF`, number; upcoming: bg `#EFE8DF` text `#989084`, number) + name (12.5px; current 800 `#5B21B6` on `#EDE9FE` radius 12; done 700 `#047857`; upcoming 700 `#989084`). Footer: `"Stage {n} of 6"` (11px/700 `#989084`).
- **Top bar** (`roadTop` = not roadSide AND not `nonverbal` AND not `lowverbal`; i.e. tabP/phone for std/supported): row of 6 segments (`title` = stage name), 8px tall, radius 999; done `#10B981`, current `#7C3AED` with `flex:2`, upcoming `#E7DFD4` `flex:1`; trailing label = current stage name (11.5px/800 `#6B6459`).
- **Non-Verbal**: no stage UI on any device. **Low Verbal** on tabP/phone: no stage UI (keeps side rail on web/tabL).

### 4.4 Prompt card (all tutors)
White card (`data-el="card"`, border `1px solid #EFE8DF`, radius `var(--rad)`, padding `var(--cardpad)`), with a 5px top accent strip in `tutC` at opacity 0.85.
- Kicker: 11.5px/800/uppercase, letter-spacing 0.06em, in `tutC`: `"{StageName} · with {TutorName}"` (e.g. "Practice · with Nova").
- Read-aloud button: 44×44 circle, border `1.5px solid #E4DCD2`, white, `🔊`, aria-label `"Read the question aloud"` → toast `"Reading aloud: {full prompt}"` + `speechSynthesis` speaks it. (Always reads the *full* prompt `task[0]`, even in Low/Non-Verbal where the short prompt is displayed.)
- `<h2>`: Fredoka 600, size `var(--h2)`, line-height 1.25, `#1F1B16`. Text = full prompt (std/supported) or short prompt (lowverbal/nonverbal).
- Sub-line (`var(--sub)`, 600, `#6B6459`): shown for std/supported only.

Per-tutor prompt copy (`TASK` map — [full prompt, sub-line, short prompt]):
| Tutor | Full prompt | Sub-line | Short prompt (Low/Non-Verbal) |
|---|---|---|---|
| nova | "Which fraction is bigger?" | "Look at the two bars, then pick >, <, or =." | "Which is bigger — 3/4 or 2/3?" |
| sage | "Read the story, then answer in your own words." | "Highlighting follows the narrator." | "Why did the fox wait by the river?" |
| spark | "Will the apple sink or float?" | "Predict first — then we test and explain." | "Make your prediction." |
| chrono | "Why did people move west in the 1840s?" | "Use the timeline and the letter for clues." | "What pulled families west?" |
| pixel | "Make the turtle draw a square… but it's drawing a triangle!" | "Run it, watch the output, then fix the bug." | "Find and fix the bug." |
| echo | "Let's practice the “sh” sound." | "Listen first, then record when you're ready." | "Say “sh” like in 'shoe'." |
| harmony | "How are you feeling right now?" | "There are no wrong answers here." | "Pick the feeling closest to yours." |
| atlas | "Match each place to its clue." | "Tab between places; Enter picks." | "Match all three places." |
| cadence | "Build a beat with 8 counts." | "Tap the grid — then press play." | "Make a pattern with both drums." |
| vigor | "March in place for 20 seconds." | "Seated marching counts just the same." | "Do your 20 seconds — your pace." |
| lingua | "Say it, then build the sentence." | "Spanish · Unit 2: Animals" | "Build “The cat drinks milk.”" |
| forge | "Test your bridge design." | "Iteration is the assignment." | "Log what happened in try 2." |
| compass | "Break the big task into steps." | "Then put them in a smart order." | "Order your study plan." |
| muse | "Make a picture that feels like 'morning'." | "Any colors. Any idea. No grades." | "Paint your morning." |

### 4.5 Check CTA row (`checkShow` = shell AND no feedback showing AND tutor is not `muse`/`harmony`)
Sticky (`position:sticky; bottom:10px`), row gap 12:
- CTA button (`data-el="cta"`): min-height `var(--ctah)`, padding 0 28px, radius 999, `background:linear-gradient(135deg,#7C3AED,#6D28D9)` (hover `linear-gradient(135deg,#6D28D9,#5B21B6)`, active scale 0.98), white text, Fredoka 600 `var(--ctafs)`, `box-shadow:0 8px 20px rgba(91,33,182,0.35)`.
- Side note (12.5px/700 `#989084`): `"Your work saves automatically"`.

Per-tutor CTA labels: nova "Check my answer"; sage "Share my answer"; spark "Lock in my prediction"; chrono "I found the reason"; pixel "I fixed it — run again"; echo "I practiced it"; atlas "Check my matches"; cadence "My beat is ready"; vigor "I did my 20 seconds"; lingua "Check my sentence"; forge "Log my iteration"; compass "My plan is ready". (Fallback "Done" exists but muse/harmony never show the CTA.)

**onCheck logic**: if not `answered` (per-tutor rule, §10.3) → toast: Low/Non-Verbal `"Pick one first 💛"`, otherwise `"Give it a try first — any attempt works. Want a hint?"`. If answered → set `fb: "ok"` when `correct !== false`, else `fb: "retry"` (per-tutor correctness, §10.3).

### 4.6 Feedback card (`fb` = "ok" | "retry"; replaces CTA row while visible)
`role="status"`, `data-el="soft"`, row layout, radius 18, padding 14px 16px, icon 22px; title 800/14.5px; body 13px/600 lh 1.5; right pill button 48px min-height, radius 999, white text, 800/13.5px.
- **ok**: icon `🌟`, title `"You reasoned it out!"`, bg `#ECFDF5`, border `1.5px solid #A7F3D0`, text `#065F46`, button `"Next stage →"` (bg `#047857`) → clears fb, `stage = min(stage+1, 5)`, sets `sess:"saving"` then `"saved"` after 800 ms.
- **retry**: icon `💭`, title `"Good thinking — not there yet"`, bg `#FFFBEB`, border `#FDE68A`, text `#713F12`, button `"Try a hint"` (bg `#B45309`) → clears fb, `hint = min(hint+1, 4)`, opens support panel/sheet.

Per-tutor **ok body** (`FBOK`):
- nova: "You compared how much is filled, not how many pieces — that's exactly how mathematicians think."
- sage: "You found the 'because' in the text and said it your way. Strong reading."
- spark: "Prediction + reason = real science. Now let's test it."
- chrono: "You connected the letter to the gold discovery — historians call that corroboration."
- pixel: "repeat 4 — the turtle drew a perfect square. You debugged like a pro."
- echo: "That 'sh' was soft and steady. Your mouth shape matched the cue."
- harmony: "Thanks for sharing your feeling. Naming it is the strong first step."
- atlas: "Three for three — you used the clue words like a real explorer."
- cadence: "Your pattern kept a steady 8 counts. That's rhythm!"
- vigor: "You finished your 20 seconds YOUR way — that's what training looks like."
- lingua: "¡Muy bien! Your sentence has all three parts: who, does, what."
- forge: "You logged what broke AND a fix idea — that's engineering."
- compass: "Your plan starts small and builds — that order will carry you to Friday."
- muse: "You made choices only you could make. That's what artists do."

Per-tutor **retry body** (`FBRT`):
- nova: "Look at how much of each bar is shaded. 3/4 fills more than 2/3 — want to see them stacked?"
- sage: "You're close. The second sentence has the 'because' — read it once more."
- spark: "Interesting guess! Let's watch what the apple actually does, then explain."
- chrono: "Check 1848 on the timeline — something shiny changed everything."
- pixel: "The turtle turned 3 times. A square needs one more turn. Where's the number 3 in your code?"
- echo: "Nice try! Rounder lips this time — like blowing a bubble. No rush."
- harmony: "There's no wrong feeling. Take your time — or pick two."
- atlas: "Two matched! For the last one, find the clue that says 'flows'."
- cadence: "Try putting one drum on count 1 so the beat has a home."
- vigor: "Ten seconds counts too. Rest, then the next ten."
- lingua: "'Bebe' goes before 'leche' — who does it, then what they do."
- forge: "What if the sticks crossed in an X under the middle? Log the idea."
- compass: "Quizzing yourself before reading is hard mode — try swapping steps 1 and 2."
- muse: "There's no 'not yet' in art — but if it doesn't feel like morning yet, add one more color."

### 4.7 Support FAB / panel / sheet
- **FAB** (`supportFab` = shell AND support closed): absolute right 16 / bottom 16, min-height 56, radius 999, bg `#1A1A2E`, white 800/14px, `🛟` + `"Support"`, shadow `0 10px 26px rgba(26,26,46,0.35)`, hover `translateY(-2px)`, `aria-label="Open support tools"`, `aria-expanded`.
- **Right panel** (`supportOpen` AND (web1440 or tabL)): `<aside aria-label="Support">`, width 252px, left border `#EDE7DF`, white. Header: `"Support"` (12px/800/uppercase `#989084`) + close `✕` (36px circle, `aria-label="Close support"`). Items = vertical list buttons (min-height 52, radius 14, border `1.5px solid #EFE8DF`, hover `border-color:#C4B5FD; background:#FBFAFF`): emoji 19px + bold 13.5px label + 11.5px `#6B6459` sub.
- **Bottom sheet** (`supportOpen` AND tabP/phone): `role="dialog" aria-label="Support tools"`, anchored bottom, radius `22px 22px 0 0`, shadow `0 -12px 40px rgba(26,26,46,0.25)`, max-height 70%, drag handle 44×5 `#E4DCD2`; items in a 2-column grid (min-height 72, column layout, emoji 22px, label 12.5/800). Close button 40px.
- Closing support resets `hint` to 0.

**Support items** (ordered; label / sub / action):
0. `🔊` "Read aloud" / "Hear the question" → read-aloud action (§4.4).
1. `🔁` "Show me differently" / "New way to see it" → toast `"{Tutor} shows the task another way (visual model swap)"`.
2. `💡` "Hint" / "Step-by-step help" → `hint = min(hint+1, 4)` (opens hint box).
3. `✏️` "Scratchpad" / "Work it out" → opens Scratchpad dialog, closes support.
4. `💬` "Ask {Tutor}" / "Chat about THIS step" → toast `"Chat opens in context: {Tutor} knows you're on Practice step 3"`.
5. `🫧` "Take a break" / "Calm corner" → toast `"Break started. The lesson waits for you — no penalty."`
6. `🅰️` "AAC & input" / "Symbols, switch, voice" → toast `"Input options: symbols, switch scanning, voice, eye-gaze targets"`.
7. `💾` "Save & exit" / "Come back later" → navigate `W1 Learner Home & Tutor Discovery.dc.html`.

Profile filtering: **Supported** removes item 3 (Scratchpad). **Low Verbal** removes item 3. **Non-Verbal** removes items 1, 3, 4. For Low/Non-Verbal, labels collapse to their first word ("Read", "Show", "Hint", "Ask", "Take", "AAC", "Save") and subs are hidden.

**Hint box** (inside panel or sheet, when `hint > 0`): `data-el="soft"`, bg `#FFFBEB`, border `1.5px solid #FDE68A`, radius 14. Header `"HINT {n} OF 4"` (11.5/800 `#8A5A00`); hint text 13px/600 `#713F12`; button (44px min-height, radius 999, border `#FDE68A`, white bg, `#8A5A00`): `"Next hint"`, or at hint 4: `"Review my attempt with {Tutor}"` → toast `"{Tutor} reviews your attempt together — never just the answer"`.
(An array `HN = ["", "Read it again", "What do we know?", "Look closer", "A worked example"]` names the 4 hint tiers but is not rendered — treat as the canonical tier names for the hint ladder.)

**Hint ladder copy per tutor** (tiers 1→4, verbatim):
- nova: 1 "Read the question again: we're comparing 3/4 and 2/3." 2 "What do you know? Both bars are the same length — only the shading differs." 3 "Look at how MUCH of each bar is filled, not how many pieces." 4 "Here's a similar one worked out: 1/2 vs 1/3 — halves are bigger pieces, so 1/2 wins."
- sage: 1 "Restate it: what was the fox doing, and when did she stop?" 2 "You know: she waited until the moon rose." 3 "The second sentence tells you WHY. Read it once more." 4 "Similar example: 'He trained daily because practice had won him races' — the 'because' holds the why."
- spark: 1 "What is the question asking? Sink means go down, float means stay up." 2 "You know: the rock sank. The ice floated." 3 "Think about which the apple is more like — heavy-for-its-size or light-for-its-size." 4 "Worked example: the ice floated because it's lighter than the water it pushes away."
- chrono: 1 "Restate: what made families leave home for the trail?" 2 "You know: the letter mentions 'land of our own'." 3 "Look at 1848 on the timeline — what was discovered?" 4 "Similar case: people moved to cities in the 1900s for jobs — movement follows opportunity."
- pixel: 1 "Read the code: how many times does the loop repeat?" 2 "You know: a square has 4 sides and 4 turns." 3 "Compare: repeat 3 gives 3 turns. What would give 4?" 4 "Worked example: a hexagon needs repeat 6 — the shape's sides match the repeats."
- echo: 1 "Listen to Echo's model once more." 2 "Watch the mouth cue: lips forward, like blowing out a candle softly." 3 "Try it slower: shhhh — long and quiet." 4 "You can tap the picture of 'shoe' instead — that counts too."
- harmony: 1 "Any feeling you pick is right — it's YOUR feeling." 2 "Where do you feel it in your body?" 3 "Would breathing together help before choosing?" 4 "You can pick two feelings if one isn't enough."
- atlas: 1 "Read each clue slowly — one word in each is a giveaway." 2 "You know: the Nile is a river. Rivers flow." 3 "Kilimanjaro is the tallest — which clue says 'highest'?" 4 "Worked example: 'city of lights' → Paris, because the clue names a nickname."
- cadence: 1 "Start simple: drum on counts 1 and 5." 2 "You know: the top row is the boom, the bottom is the clap." 3 "Try copying Echo... I mean Cadence's pattern: boom · rest · clap · rest." 4 "Worked example: heartbeat rhythm = boom on 1, boom on 3."
- vigor: 1 "Watch the demo once more — knees up, arms swing." 2 "You know: seated version = lift heels and pump arms." 3 "Break it up: 10 seconds, rest, 10 seconds." 4 "Any movement you can do IS the exercise. Rest is training too."
- lingua: 1 "Listen once more: 'el GAH-toh'." 2 "You know: 'el gato' is already placed — what does the cat DO?" 3 "'Drinks' in Spanish starts with 'b' — bebe." 4 "Worked example: 'El perro come pan' = the dog eats bread — same shape: who, does, what."
- forge: 1 "Restate the goal: hold one bottle for 10 seconds." 2 "You know: try 1 leaned left after 4 seconds." 3 "What could stop the lean? More sticks low, or crossed sticks?" 4 "Worked example: triangles don't fold — squares do. Where could a triangle go?"
- compass: 1 "Restate the goal: be ready for Friday's quiz." 2 "You know: reading notes usually comes before quizzing yourself." 3 "Which step is quickest? Sometimes starting small builds momentum." 4 "Worked example: for a spelling test — read, cover, write, check."
- muse: 1 "There's no wrong picture — what does morning FEEL like to you?" 2 "Think of one morning thing: light, cereal, birds, quiet." 3 "Pick just two colors that feel like waking up." 4 "Muse's example: a yellow line over blue — sunrise over blankets. Yours will be different — good."

### 4.8 AAC quick-words toolbar (Non-Verbal only, `aacShow = nonverbal && shell`)
Sticky bottom `role="toolbar" aria-label="Quick words"`, white, top border `1.5px solid #E4DCD2`, padding 10px 14px, 4 equal buttons (min-height 60, radius 14, column, emoji 20px, 800/12px `#1F1B16`):
- `✅` "Yes" — bg `#DCFCE7`, border `#86EFAC`
- `❌` "No" — bg `#FEE2E2`, border `#FCA5A5`
- `🖐️` "Help" — bg `#FFF7E6`, border `#F4D9A6`
- `🫧` "Break" — bg `#EBF7F8`, border `#BFE3E8`
Tap → toast `AAC: "Yes" spoken aloud` (etc.).

### 4.9 Scratchpad dialog (`scratchOpen`; opened from Nova's "✏️ Scratchpad" button or support item)
Fixed full-screen scrim `rgba(26,26,46,0.45)` (z 40); dialog `aria-label="Scratchpad"`, bg `#FFFDF8`, radius 20, shadow `0 24px 70px rgba(26,26,46,0.4)`, width `min(780px, 94vw)`.
- Title: `"Scratchpad"` (Fredoka 600 17px) + hint `"draw with mouse, finger, or stylus"` (12/700 `#989084`).
- Buttons: `"✏️ Pen"` / `"◻ Eraser"` (toggle pair, `aria-pressed`; active style = green pill: border `#10B981`, bg `#ECFDF5`, text `#047857`; inactive: border `#E4DCD2`, white, `#5E5750`); `"Start fresh"` (clears all canvases); `"Done"` (bg `#7C3AED`, white) closes.
- Canvas: 1480×820, `aria-label="Drawing area"`, bg `#FFFDF8`, border `1.5px solid #E7DFD4`, radius 14, `touch-action:none`, crosshair cursor. Pointer draw: pen `#5B21B6` width 6 (round cap/join); eraser `destination-out` width 48. (On Muse the same handlers draw with `museColor` width 16.)
- Footer: `"Auto-saves with your work · never graded"` (11.5/700 `#989084`).

### 4.10 Toast
Fixed bottom-center pill, bg `#1A1A2E`, white 13.5/700, radius 999, padding 11px 20px, shadow `0 10px 30px rgba(26,26,46,0.35)`, max-width 80vw, `role="status"`, auto-dismiss after **3200 ms**.

---

## 5. Workbench cards (the per-tutor 30%)

All workbench cards share: white `data-el="card"`, border `1px solid #EFE8DF`, radius `var(--rad)`, padding `var(--cardpad)`. `spark2col` grid = `1fr 1.2fr` (narrow: `1fr`) — used by Spark, Pixel, Atlas, Forge.

### 5.1 Nova — Mathematics (`wbNova`)
- **Fraction bars** (two): label 13.5/800 `#5B4B8A` — `"3/4"` (4 cells, 3 filled `#7C3AED`, `role="img" aria-label="3 of 4 parts filled"`) and `"2/3"` (3 cells, 2 filled `#0891B2`, aria `"2 of 3 parts filled"`). Cells: `flex:1; radius 7px; border 1.5px solid {color}55`; unfilled bg `#FFFFFF`. Row height 44px, gap 3.
- **Number line** (decorative, aria-hidden): 10px bar `linear-gradient(90deg,#EDE9FE,#F5F3FF)`; endpoints `"0"` and `"1"` (11/700 `#989084`); marker 14×24 radius 6 `#7C3AED` at 75%.
- **Answer radiogroup** `aria-label="Your answer"`: options `"3/4 is bigger"`, `"They're equal"`, `"2/3 is bigger"` (Non-Verbal: first 2 only). Buttons min-height 52, radius 16, 800/14.5px; selected: border `2px solid #7C3AED`, bg `#EDE9FE`, text `#5B21B6`; unselected: border `#E4DCD2`, white, `#1F1B16`; hover `border-color:#C4B5FD`.
- **Tool buttons**: `"🔁 Show another way"` → toast `"Nova shows the same fractions on a number line instead"`; `"✏️ Scratchpad"` → opens Scratchpad. Both min-height 48, radius 999, border `#E4DCD2`, white, 800/13.5 `#5B4B8A`.
- Correctness: pick index 0 ("3/4 is bigger") = correct.

### 5.2 Sage — Reading & Writing (`wbSage`)
- **Toggles row**: `"Aa Highlight words"` (default ON), `"Dyslexia-friendly"` (default OFF) — green toggle pill style (active: border `#10B981`, bg `#ECFDF5`, `#047857`; inactive border `#E4DCD2` white `#5E5750`; min-height 44); `"▶ Read along"` (static green-text pill) → read-aloud action.
- **Passage box** (bg `#FFFDF8`, border `#F0E9DF`, radius 14, padding 14px 16px, weight 600, `#1F1B16`): sentence 1 `"The fox waited by the river until the moon rose."` — when highlight ON gets `background:#FDE68A; radius 4; padding 1px 2px` (simulates narrator-following highlight); sentence 2 `" She was patient, because patience had fed her before."` Dyslexia mode: 17px / line-height 2 / letter-spacing 0.03em / word-spacing 0.16em (else 15.5px / 1.7).
- **Vocab chips** (green pills, border `#A7F3D0`, bg `#ECFDF5`, `#047857`): `"✨ patient"`, `"✨ rose (the moon)"`, `"✨ fed"` → toast `"Vocabulary: '{word}' — tap to hear and see a picture"`.
- **Answer box** (`data-el="soft"`, bg `#FAF7F2`, border `#F0E9DF`, radius 16): question `"Why did the fox wait?"` (800/14); mode toggles `"⌨️ Type"` / `"🎙️ Say it"` (same green toggle style; default Type). Dashed answer area (border `1.5px dashed #DDD2C4`, radius 12, min-height 52): Type → `"Because being patient helped her catch food before…"` in `#1F1B16`; Say-it → `"🎙️ Listening… speak your answer, I'll write it down."` in `#047857`.
- `answered` always true (free response).

### 5.3 Spark — Science (`wbSpark`)
- **Tabs**: `"1 · Predict"`, `"2 · Observe"`, `"3 · Explain"` (active: border `#F59E0B`, bg `#FEF3C7`, `#8A5A00`).
- **Left "tank" panel** (bg `#F0F9FF`, border `1.5px solid #BAE6FD`, radius 18): header `"The tank"` (12/800 uppercase `#0E7490`), jar emoji `🫙` 56px, row `🪨 🍎 🧊` 34px, caption `"rock · apple · ice"` (12.5/700 `#0E7490`).
- **Right column**: question per tab (13.5/800 `#8A5A00`): `"My prediction:"` / `"What I observed:"` / `"My explanation:"`. Choice buttons per tab (Non-Verbal: first 2 only; selected border `2px solid #F59E0B` bg `#FFFBEB`):
  - Predict: `"It will sink 🔻"`, `"It will float 🔺"`, `"Half and half ➖"`
  - Observe: `"It floated high"`, `"It floated low"`, `"It sank"`
  - Explain: `"Apples hold air inside"`, `"Apples are heavy"`, `"The water pushed it up"`
- **Notebook strip** (bg `#FFFBEB`, border `#FDE68A`, radius 12, 12.5/700 `#8A5A00`): `📓 My notebook: “{note}”` where note per tab = `"I think it floats because apples bob at Halloween."` / `"It floated with a little poking out."` / `"Apples must be lighter than the water they push away."`
- Any prediction counts as correct (`correct: true`).

### 5.4 Chrono — Social Studies (`wbChrono`)
- **Story/Facts toggle** (hidden for Early age): `"📖 Story"` / `"📋 Facts"` (green toggle style; default Story).
- **Timeline** (`aria-label="Timeline"`, horizontal scroll): 4 event buttons (min-height 64, column: icon 17px, year 12/800, name 11/700 `#6B6459`; selected border `2px solid #6366F1` bg `#EEF2FF`; default selection = index 1) joined by 26×3px `#DDD2C4` connectors after the first three: `🚂 1830 Railroads`, `📜 1841 Oregon Trail`, `✨ 1848 Gold found`, `🏠 1862 Homestead Act`.
- **Two-column zone** (`chronoCols`: `1fr 1.2fr`, but `1fr` when narrow OR Early age):
  - **Primary source panel** (hidden for Early; bg `#EEF2FF`, border `1.5px solid #C7D2FE`, radius 16, `#312E81`): header `"Primary source"` (11/800 uppercase); quote + attribution flip via the perspective button — default: `“Amos writes there is land here for any family willing to work it — land of our own at last.”` / `"— Letter read aloud in the Parker home, 1846"`; flipped: `“We passed three wagons turning back today. The mountains take more than they give, whatever the letters say.”` / `"— Trail diary of E. Whitcomb, 1849 (a doubting voice)"`.
  - **Body panel** (bg `#FAF7F2`, border `#F0E9DF`): Story mode: `"Sarah's family packed everything into one wagon. Her father read a letter from Uncle Amos out loud twice — the part about land, and the part about gold."` Facts mode (newline bullets): `"• 1840s: ~400,000 people traveled west on overland trails.\n• Main pulls: free/cheap farmland, gold (after 1848), a fresh start.\n• The journey took 4–6 months by wagon."` Plus button `"🔄 See another perspective"` (border `#C7D2FE`, bg `#EEF2FF`, `#4338CA`) → toggles the source flip.
- `answered` always true.

### 5.5 Pixel — Coding (`wbPixel`)
- **Mode toggle** (hidden for Early — Early is always Blocks): `"🧩 Blocks"` / `"⌨️ Code"` (green toggle style).
- **Run controls** (right-aligned): `"▶ Run"` (bg `#0891B2`, white, hover `#0E7490`), `"Step"` (border `#A5F3FC`, bg `#ECFEFF`, `#0E7490`), `"Reset"` (border `#E4DCD2`, white, `#5E5750`).
- **Blocks view** (`role="list" aria-label="Your program — use arrow keys to reorder"`): starting program `["fwd","right","fwd","star"]`. Block styles (row, min-height 52, radius 14, white text 800/13.5): `fwd` = `⬆️ move forward` on `#0891B2`; `right` = `↩️ turn right` on `#7C3AED`; `star` = `⭐ draw star` on `#F59E0B`. Each block has `↑`/`↓` buttons (34px, `aria-label "Move up"/"Move down"`, translucent white) that swap adjacent entries.
- **Code view** (Middle/HS only, mode=text): dark editor `#1A1A2E`, JetBrains Mono 12.5/1.7 `#E2E8F0`:
  ```
  repeat 3:
    move_forward()
    turn_right()
    draw_star()
  ```
  with `draw_star()` colored `#67E8F9`.
- **Output console** (`aria-label="Output"`, bg `#0F172A`, `#86EFAC`, JetBrains Mono 12.5, min-height 110): default `"› ready."`. Run (≥1 `right` block): `"› running…\n› drew 3 sides 🐢\n› hmm — that's a triangle, not a square"`; Run (no turns): `"› running…\n› the turtle went straight off the screen!"` — both set `pixelErr=true`. Step: `"› step 1: move forward ✓\n› turtle at (0, 40), facing north"` (`pixelErr=false`). Reset clears output and error.
- **Error coach box** (only when `pixelErr`; bg `#FFF7E6`, border `1.5px solid #F4D9A6`, `#8A5A00`): `"🔍 Your loop runs 3 times, but the star needs 4 turns. Try changing “repeat 3” to “repeat 4”."`
- `answered` = output non-empty; `correct` = ≥1 `right` block AND `pixelErr === false` (i.e. after Step/fix, not right after a failing Run).

### 5.6 Echo — Speech (`wbEcho`) — has a permission state machine
Card is center-aligned. Demo toggle link at bottom: `"demo: toggle mic permission"` (11/700 `#B9AFA2`, underlined) flips `echoMic`.
- **Mic granted** (`echoMicOk`):
  - Mouth cue: `👄` 44px + Fredoka 600 30px `#BE185D` `“sh”` + `"Lips forward, quiet breath — like “shhh”"` (13/700 `#6B6459`).
  - Buttons: `"🔊 Listen to Echo"` (border `#FBCFE8`, bg `#FDF2F8`, `#BE185D`) → toast `"Echo says: shhh — soft like a wave"` + TTS "shhh"; **Record toggle** `"⏺ Record me"` → `"⏹ Stop"` (`aria-pressed`; bg `#EC4899` idle / `#BE185D` recording, white, min-height 56) — first press marks `echoTook=true`; `"▶ Hear me"` (neutral pill) → toast `"Playing your recording…"` or, before any take, `"Record something first — whenever you're ready"`.
  - **Waveform** (`role="img" aria-label="Your sound wave"`): 16 bars, 7px wide, radius 4; before a take: flat 8px `#F3D9E5`; after: `#EC4899` with heights `10 + |sin(i×1.7)|×34` px.
  - Reassurance: `"No timers here. Try as many times as you like. 💗"`
  - Alternatives: `"Tap instead"`, `"Use symbols"` → toast `"Switched to tap/symbol response — same activity, your way"`.
- **Mic denied** (`echoMicDenied`):
  - `🎙️` 44px; title Fredoka 600 20px `"Echo can't hear you yet"`; body (14/600 `#6B6459`, max-width 380): `"The microphone is turned off for AIVO. A grown-up can turn it on in settings — or we can practice by tapping instead."`
  - CTA `"How to turn it on"` (`data-el="cta"`, bg `#7C3AED`, white) → toast `"Instructions for a grown-up appear (Settings → AIVO → Microphone)"`; secondary `"Practice by tapping"` → same alt-mode toast.
- `answered` = `echoTook`; always correct.

### 5.7 Harmony — Social-Emotional (`wbHarmony`) — no Check CTA
- **Feelings radiogroup** `aria-label="How are you feeling?"`, 4-col grid: `😀 Happy`, `😟 Worried`, `😡 Frustrated`, `😴 Tired` (Non-Verbal: first 3). Tiles min-height 88, radius 18, emoji 34px, label 13/800; selected border `2.5px solid #8B5CF6` bg `#F5F3FF`.
- Line: `"Every feeling is okay. Feelings give us information. 💜"` (12.5/700 `#6B6459`, centered).
- **Response panel** (after a pick; bg `#F5F3FF`, border `1.5px solid #DDD6FE`, radius 16): message (800/14 `#5B21B6`) per feeling:
  - Happy: "Happy is wonderful — let's carry it into a scenario."
  - Worried: "Worried makes sense sometimes. Want to breathe together first?"
  - Frustrated: "Frustration means you care. Let's cool the engine, then look at what happened."
  - Tired: "Tired is real. A slow activity might fit better right now."
  - Buttons (white pills, border `#DDD6FE`, `#5B21B6`): `"🌬️ Breathe with me"` → toast `"4-count breathing circle opens — no timer pressure"`; `"🎭 Try a scenario"` → toast `"Scenario: 'Two friends want different games.' Explore perspectives…"`; `"🔒 Private reflection"` → toast `"Private reflection open — never scored, never shared"`.
  - Footer (11.5/700 `#8B7FB8`): `"Private reflection stays yours. It is never scored or shared."`

### 5.8 Atlas — Geography & Cultures (`wbAtlas`)
- **Map panel** (bg `#F0FDFA`, border `1.5px solid #99F6E4`, radius 18): `<image-slot id="atlas-map-east-africa" shape="rounded" radius="12" placeholder="East Africa map tile — drop licensed geo asset">` in a 150px-tall box; caption `"Region: East Africa · interactive map layer at implementation"` (12.5/800 `#0F766E`); note `"Keyboard works too — Tab between places, Enter to pick."` (11.5/700 `#6B6459`).
- **Match column**: header `"Match the place to its clue"` (13.5/800 `#0F766E`). Three progressive match buttons (min-height 56, radius 14; matched: border `2px solid #14B8A6`, bg `#F0FDFA`, trailing `✓` in `#0F766E`):
  - `🏔️` **Kilimanjaro** — "Africa's highest peak"
  - `🌊` **The Nile** — "It flows north to the sea"
  - `🏝️` **Zanzibar** — "An island of spices"
  - Clicking row *i* sets `atlasPick = max(atlasPick, i+1)` (rows check off cumulatively; prototype simplification of the matching interaction).
- `answered`/`correct` when all 3 matched (`atlasPick ≥ 3`).

### 5.9 Cadence — Music & Rhythm (`wbCadence`)
- **Transport**: `"▶ Play my beat"` ↔ `"⏸ Pause"` (bg `#A21CAF`, hover `#86198F`, white) → toggles `cadPlaying` + toast (`"Playing: captions show 'boom · clap' as the sweep moves"` / `"Paused"` — note the source reads the pre-toggle value, so the strings fire on the opposite transition); `"👂 Listen & repeat"` (border `#F5D0FE`, bg `#FDF4FF`, `#A21CAF`) → toast `"Cadence plays a model pattern, then waits for yours"`; `"👁️ Visual-only mode"` toggle (green toggle style, `aria-pressed`).
- **Sequencer** `role="grid" aria-label="Rhythm sequencer — 2 instruments by 8 beats"`: 2 rows (`🥁` drum, `👏` clap) × 8 cells. Cell: `flex:1; height:44px; radius 10`; ON = bg+border `#D946EF`; OFF = bg `#FDF4FF`, border `#E4DCD2`; `aria-label` = `"Drum beat {n}, on/off"` / `"Clap beat {n}, on/off"`; tap toggles. Default pattern ON: drum beats 1 & 5, clap beats 3 & 7 (keys `0-0`,`0-4`,`1-2`,`1-6`).
- Caption note: `"🎧 Sound is captioned: “boom · boom · clap” shows as it plays."` (12.5/700 `#6B6459`).
- `answered` = at least one cell on.

### 5.10 Vigor — PE & Health (`wbVigor`)
- **Position toggle**: `"🧍 Standing"` / `"🪑 Seated"` (green toggle style; default Standing).
- **Exercise panel** (bg `#F0FDF4`, border `1.5px solid #BBF7D0`, radius 18): `<image-slot id="vigor-demo" shape="rounded" radius="14" placeholder="Movement demo — drop video still">` (128×96); title Fredoka 600 19px `#166534`: `"March in place"` (seated: `"Seated march"`); description (13/700 `#166534` @ 0.8): `"Knees up, arms swinging — your pace"` (seated: `"Lift heels, pump arms — same workout, seated"`); **timer** Fredoka 600 34px `#166534`, format `0:SS` counting down from `0:20` at 1 s intervals; buttons `"Start"` ↔ `"Pause"` (bg `#16A34A`, white) and `"Rest"` (border `#BBF7D0`, white bg, `#166534`) → stops+resets, toast `"Resting — rest is part of training"`. On reaching 0: resets to 0:20 + toast `"20 seconds done — however you moved, it counts! 💚"`.
- **Effort scale**: label `"How hard did that feel?"` (13/800 `#6B6459`); five `💗` buttons 48×48, radius 14, `aria-label "Effort {n} of 5"`, `aria-pressed`; rating fills hearts 1..n (selected: border `#22C55E`, bg `#F0FDF4`; unselected greyscale at 50% opacity).
- **Safety strip** (bg `#FFF7E6`, radius 12, 12.5/700 `#8A5A00`): `"🦺 Safety first: clear space around you. Stop any time — resting is part of training. There's no losing in movement."`
- `answered` = effort rating chosen.

### 5.11 Lingua — World Languages (`wbLingua`)
- **Word card** (bg `#F0F9FF`, border `1.5px solid #BAE6FD`, radius 18): `🐱` 52px; `"el gato"` Fredoka 600 26px `#0369A1`; `"el GAH-toh · the cat"` (13/700 `#0369A1` @ 0.85); buttons `"🔊 Listen"` (white, border `#BAE6FD`, `#0369A1`) → toast `"Lingua: 'el gato' — listen and repeat"` + TTS "el gato"; `"🎙️ Say it"` (bg `#0891B2`, white) → toast `"Listening… or tap the words instead — both count"`.
- Instruction (13.5/800 `#0369A1`): `"Build the sentence: “The cat drinks milk.”"`
- **Sentence row** (`aria-label="Your sentence"`): placed chips (bg `#E0F2FE`, border `1.5px solid #7DD3FC`, radius 12, 800/15 `#0369A1`) starting as `El`, `gato`; trailing dashed slot `"next word…"` (dashed `#BAE6FD`, `#7DD3FC`).
- **Word bank** buttons (border `2px solid #BAE6FD`, white, 800/15 `#0369A1`): `bebe`, `leche`, `pan`, `come` — tap appends to the sentence until it holds 4 words.
- Footnote (12/700 `#6B6459`): `"Tap the words — no dragging needed. Home language hints: “leche = milk” 🏠"`
- `answered` = 4 words built (correctness not word-checked in prototype; target sentence is "El gato bebe leche").

### 5.12 Forge — Engineering (`wbForge`)
- **Challenge banner** (bg `#FEF2F2`, border `1.5px solid #FECACA`, radius 16, 13.5/700 `#991B1B`): `"🎯 Challenge: build a bridge from 10 craft sticks that holds one full water bottle."`
- **Materials column** (header `"Materials"`, 12/800 uppercase `#991B1B`): checklist buttons (`aria-pressed`; checked: border `#FCA5A5`, bg `#FEF2F2`, checkbox 26px `#DC2626` with white `✓`): `"10 craft sticks"` (checked by default), `"Glue dots"`, `"One water bottle (the load)"`.
- **Test log column** (header `"Test log"`): log box (bg `#FAF7F2`, border `#F0E9DF`, radius 14, 13/600): `"Try 1 — held for 4 seconds, then leaned left. 📸 photo saved"` then `"Try 2 — not logged yet"` → after logging: `"Try 2 — held the full 10 seconds with crossed sticks! 🎉"`. Buttons: `"📸 Add photo"` (white, border `#FECACA`, `#991B1B`) → toast `"Camera opens — photo attaches to try 2"`; `"🧪 Log a test"` (bg `#DC2626`, hover `#B91C1C`, white) → sets `forgeTested` + toast `"Test logged. Iteration counted — that's the real win"`.
- **Growth strip** (bg `#F0FDF4`, 12.5/700 `#166534`): `"🔁 Engineers iterate! Every wobble teaches you something a first-try success can't."`
- `answered` = a test logged.

### 5.13 Compass — Life Skills (`wbCompass`)
- Header: `"Big task: “Study for Friday's science quiz”"` (13.5/800 `#9A3412`) + link-button `"from your real homework list →"` (12/800 `#6D28D9`, underlined) → navigates to **`W3 Homework Helper.dc.html`**.
- **Steps list** `role="list" aria-label="Steps — use arrows to reorder"` — 4 reorderable rows (min-height 56, radius 14; done: border `#FDBA74`, bg `#FFF7ED`, opacity 0.75; checkbox 30px, done `#F97316` with `✓`, `aria-label "Mark done: {label}"`; minutes pill 11.5/800 `#9A3412` on `#FFF7ED`; `↑`/`↓` 34px buttons on `#FFF7ED` border `#FED7AA`):
  1. "Read my science notes" — "10 min" (done by default)
  2. "Make 5 flash cards" — "15 min"
  3. "Quiz myself once" — "10 min"
  4. "Mark tricky ones for Nova" — "5 min"
- Footer row: `"Plan total: 40 min"` (12.5/800 `#6B6459`; total = sum of all steps, always 40) + `"💾 Save as my routine"` (border `#FED7AA`, bg `#FFF7ED`, `#9A3412`) → toast `"Saved as 'Quiz prep' routine — reusable for any test"`.
- `answered` = ≥2 steps checked done.

### 5.14 Muse — Art (`wbMuse`) — no Check CTA
- **Palette row**: label `"My palette:"` (12/800 `#7E22CE`); six 40×40 swatches (radius 12, `aria-label "Color {hex}"`, `aria-pressed`; selected ring `3px solid #1F1B16`, unselected `#FFFFFF`): `#7C3AED` (default), `#F59E0B`, `#0891B2`, `#EC4899`, `#10B981`, `#1F1B16`; `"Start fresh"` (neutral pill) clears the canvas.
- **Canvas**: 1480×700, `aria-label="Painting canvas — draw freely with your color"`, bg `#FFFDF8`, border `1.5px solid #EFE8DF`, radius 14, `touch-action:none`; brush = selected color, width 16, round caps.
- **Footer**: `"📸 Photograph my real artwork"` → toast `"Camera opens — your physical artwork joins your portfolio"`; `"💡 Inspiration card"` → toast `"Inspiration: 'What color is the first sound you hear at breakfast?'"` (both border `#E9D5FF`, bg `#FAF5FF`, `#7E22CE`); right note `"No grades in art — only your ideas. 🎨"` (12/700 `#6B6459`).
- (`answered` rule references `museMap` keys > 3, but `museMap` is never written by the drawing code — moot since Muse shows no Check CTA.)

---

## 6. Responsive behavior per device width

| Behavior | Web 1440 | Tab landscape 1194 | Tab portrait 834 | Phone 390 |
|---|---|---|---|---|
| Browser chrome bar (`aivo.app` URL) | yes | no | no | no |
| Phone status bar (`9:41` / `𝗹𝗹𝗹 ▮`) | no | no | no | yes |
| Frame corner radius | 14px | 14px | 14px | 34px |
| `narrow` (<700) | no | no | no | **yes** |
| Stage **side rail** (std/supported/lowverbal) | yes | yes | no | no |
| Stage **top bar** (std/supported only) | — | — | yes | yes |
| Stage UI for Low Verbal | side rail | side rail | none | none |
| Stage UI for Non-Verbal | none | none | none | none |
| Support opens as | right panel (252px) | right panel | bottom sheet | bottom sheet |
| Header promise line | shown | shown | shown | hidden |
| Exit label | "Save & exit" | "Save & exit" | "Save & exit" | "Exit" |
| `--pad` / `--cardpad` | 24px / 20px | 24px / 20px | 24px / 20px | 14px / 14px |
| 2-col workbench grids (`spark2col`, Pixel, Atlas, Forge) | `1fr 1.2fr` | `1fr 1.2fr` | `1fr 1.2fr` | `1fr` |
| Chrono columns | `1fr 1.2fr` (Early: `1fr`) | same | same | `1fr` |

Frame scaling: the whole device frame scales down uniformly to fit the preview column; layout metrics above are in device px.

---

## 7. Support-profile differences (exact deltas)

Base tokens (Standard): `--rad:20px`, `--h2:20px` (mid), `--sub:13.5px`, `--ctah:52px`, `--ctafs:16px`.

| Aspect | Standard | Supported | Low Verbal | Non-Verbal | Pre-Symbolic |
|---|---|---|---|---|---|
| Screen | full shell | full shell | full shell | full shell | **replaced** by cause-effect screen (§3) |
| `--rad` (card radius) | 20px | **24px** | **24px** | 20px | n/a |
| `--h2` (prompt size, mid age) | 20px | **24px** | **24px** | 20px | n/a |
| `--sub` | 13.5px | **15px** | 13.5px | 13.5px | n/a |
| `--ctah` (CTA height) | 52px | **60px** | **60px** | **60px** | n/a |
| `--ctafs` (CTA font) | 16px | **18px** | **18px** | 16px | n/a |
| Prompt text | full + sub-line | full + sub-line | **short prompt, no sub** | **short prompt, no sub** | n/a |
| Stage UI | rail/top per device | rail/top per device | rail on web/tabL only; nothing on tabP/phone | **none anywhere** | none |
| Choice-count trimming | full | full | full | **Nova→2, Spark→2, Harmony→3** | n/a |
| Support menu | all 8 items | minus Scratchpad | minus Scratchpad; labels 1st-word only, no subs | minus "Show me differently", Scratchpad, "Ask {Tutor}"; labels 1st-word only, no subs | n/a |
| AAC quick-words bar (Yes/No/Help/Break) | no | no | no | **yes** | n/a (Help/Break buttons built into screen) |
| Unanswered-check toast | "Give it a try first — any attempt works. Want a hint?" | same | **"Pick one first 💛"** | **"Pick one first 💛"** | n/a |
| screenLabel suffix | — | — | — | — | " · Pre-Symbolic" |

## 8. Session states (pill + banner)

Pill: 12px/800, radius 999, padding 5px 12px, `role="status"`. Banner only when text non-empty.

| key | Pill text | text color | bg | border | Banner copy |
|---|---|---|---|---|---|
| `saved` | "✓ Saved" | `#047857` | `#ECFDF5` | `#A7F3D0` | — |
| `saving` | "Saving…" | `#8A5A00` | `#FFFBEB` | `#FDE68A` | — |
| `offline` | "📴 Offline" | `#8A5A00` | `#FFF7E6` | `#F4D9A6` | "You're offline. Keep going — everything saves on this device and syncs later." |
| `reconnecting` | "↻ Reconnecting" | `#0E7490` | `#ECFEFF` | `#A5F3FC` | "Reconnecting… your work is safe. Nothing will be lost." |
| `resumed` | "▶ Resumed" | `#5B21B6` | `#F5F3FF` | `#DDD6FE` | "Welcome back! You're right where you left off — Practice, step 3." |
| `complete` | "🎉 Complete" | `#5B21B6` | `#F5F3FF` | `#DDD6FE` | "Lesson complete! You worked through all 6 stages. Your reflection is saved for {TutorName} next time." |

Banner style: bg/border/text use the pill's bg/border/text colors; radius 14; margin `12px 18px 0`.

## 9. Age-band / register differences

- `--h2` shrinks by **2px for High school** (std/nonv: 18px; supported/lowverbal: 22px). Early and Middle are identical sizes.
- **Chrono**: Early hides the Story/Facts toggle and the Primary-source panel and collapses to one column (`chronoRich = age !== "early"`).
- **Pixel**: Early hides the Blocks/Code toggle and is locked to Blocks (`pixelModeToggle = age !== "early"`; `pixelIsText` requires non-early).
- No other copy or layout changes are keyed to age in this prototype.

## 10. State machine & data rules (JS)

### 10.1 Initial state (defaults)
```
tut:"nova", dev:"web1440", lv:"std", age:"mid", stage:3, sess:"saved",
supportOpen:false, scratchOpen:false, padTool:"pen", hint:0, fb:"", toast:"",
novaPick:-1, sageHl:true, sageDys:false, sageMode:"type", sparkTab:0, sparkPick:-1,
chronoMode:"story", chronoEv:1, chronoFlip:false,
pixelMode:"blocks", pixelBlocksArr:["fwd","right","fwd","star"], pixelOut:"", pixelErr:false,
echoMic:true, echoRec:false, echoTook:false, harmPick:-1, atlasPick:0,
cadOn:{"0-0":1,"0-4":1,"1-2":1,"1-6":1}, cadPlaying:false, cadVis:false,
vigMode:"stand", vigRun:false, vigT:20, vigEff:-1,
lingBuilt:["El","gato"], forgeChecks:{0:1}, forgeTested:false,
compDone:{0:1}, compOrder:[0,1,2,3], museColor:"#7C3AED", museMap:{},
hc:false, rm:false, ht:false, canvasW:1100
```

### 10.2 Hint ladder
`hint` ∈ 0..4. Sources of +1: support "Hint" item, retry-feedback "Try a hint" button, "Next hint" button (caps at 4). At 4 the button becomes `"Review my attempt with {Tutor}"` → toast `"{Tutor} reviews your attempt together — never just the answer"` (never reveals the answer). Closing support resets hint to 0. Tier names (canonical, unrendered): 1 "Read it again", 2 "What do we know?", 3 "Look closer", 4 "A worked example".

### 10.3 Answered / correct rules per tutor
`answered`: nova `novaPick > -1`; sage `true`; spark `sparkPick > -1`; chrono `true`; pixel `pixelOut.length > 0`; echo `echoTook`; harmony `harmPick > -1`; atlas `atlasPick >= 3`; cadence any `cadOn` key; vigor `vigEff > -1`; lingua `lingBuilt.length >= 4`; forge `forgeTested`; compass ≥2 `compDone` keys; muse >3 `museMap` keys (unreachable — no CTA anyway).
`correct` (undefined ⇒ treated as correct, since check passes when `correct !== false`): nova `novaPick === 0`; spark `true`; harmony `true`; echo `true`; atlas `atlasPick >= 3`; pixel `(≥1 "right" block) && !pixelErr`.

### 10.4 Stage advance
"Next stage →" (ok feedback): `stage = min(stage+1, 5)`, `sess:"saving"` → after **800 ms** → `"saved"`.

### 10.5 Timers
- Toast auto-dismiss 3200 ms.
- Vigor countdown: 1000 ms interval from 20; on 0 → reset to 20, stop, toast. Pause stops the interval; Rest stops and resets.
- Presym tile pulse: `pulseTile 3s ease-in-out infinite` (off under Reduced motion).

### 10.6 Canvas drawing (shared handlers for Scratchpad + Muse)
Pointer capture on down; draw on move with round cap/join; stroke `#5B21B6` width 6 (Muse: `museColor`, width 16); eraser mode `destination-out`, width 48; coordinates scaled from CSS box to canvas resolution. "Start fresh" clears **all** `canvas[data-pad="1"]` elements.

### 10.7 Speech synthesis
`speechSynthesis.speak` used for: read-aloud (full prompt), Echo "Listen to Echo" ("shhh"), Lingua "Listen" ("el gato"), Pre-Symbolic tile (the tile word). All wrapped in try/catch.

## 11. Routes, deep links & navigation targets

- Canonical route shown for every state: **`/learner/lesson/run_483?tutor={tut}`** (query param = tutor key; e.g. `?tutor=nova` … `?tutor=muse`). Web chrome shows `aivo.app` + route.
- "Save & exit" (header) and support "Save & exit" → `W1 Learner Home & Tutor Discovery.dc.html` (product: learner home).
- Compass "from your real homework list →" → `W3 Homework Helper.dc.html` (product: homework helper).

## 12. Assets referenced

- `apps/web/public/assets/aivo-logo-purple.png` (rail logo, alt "AIVO Learning")
- `packages/brand/assets/tutors/{nova|sage|spark|chrono|pixel|echo|harmony|atlas|cadence|vigor|lingua|forge|compass|muse}.png` (avatars)
- `<image-slot id="atlas-map-east-africa">` — placeholder "East Africa map tile — drop licensed geo asset"
- `<image-slot id="vigor-demo">` — placeholder "Movement demo — drop video still"
- Google Fonts: Fredoka, Nunito, Inter, JetBrains Mono

## 13. Screen/state inventory (count)

Primary combos = **14 tutors × 5 support profiles = 70** distinct screens (Pre-Symbolic replaces the shell with a per-tutor cause-effect screen; Std/Supported/LowVerbal/NonVerbal are distinct shell configurations per §7). Orthogonal modifier axes multiply on top: 4 devices (§6), 3 age registers (§9), 6 session states (§8), 6 stages (kicker + rail position), 3 QA toggles, plus overlays (support panel/sheet, hint 1–4, scratchpad, feedback ok/retry, AAC bar, Echo mic-denied, toast).
