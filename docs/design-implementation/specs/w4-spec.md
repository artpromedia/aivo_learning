# W4 — Staff, School & Provider IEP Platform — Implementation Spec

Source: `/home/user/AIVO-LEARNING-ENTERPRISE-READY/design_handoff_aivo_redesign/W4 Staff IEP Platform.dc.html` (read in full, 1016 lines).
This spec is verbatim-exhaustive: all copy strings, colors, styles, state keys, and behaviors are transcribed from the prototype. Implementers should not need to reopen the HTML.

Preview canvas props: `{"$preview": {"width": 1500, "height": 940}}`.

---

## 0. Scope note (dimensions present vs absent)

This prototype's control rail exposes **four orthogonal dimensions**:

1. **Screens** (22 rail entries → 17 screen keys; see §2).
2. **Device widths** (4 chips: `web1440`, `tabL`, `tabP`, `ph390`).
3. **Data & recovery states** (8 chips: `saved`, `saving`, `offline`, `unavailable`, `conflict`, `stale`, `expired`, `readonly`).
4. **Accessibility QA toggles** (2 chips: `hc` high contrast, `ht` 48px hit targets).

**There are NO support-profile (Standard/Supported/Low Verbal/Non-Verbal/Pre-Symbolic), age-band/register, or locale dimensions in this W4 file.** Those dimensions belong to other workflows in this design handoff (learner-facing prototypes). W4 is staff-facing only; every screen renders in a single adult/professional register, English only. If a spec section for those is required by a shared template, the correct answer for W4 is "not applicable — not present in this prototype."

---

## 1. Global chrome, tokens, assets

### 1.1 Head / assets referenced
- `<script src="./support.js">` (prototype harness).
- Design-system CSS/JS:
  - `_ds/aivo-learning-design-system-ef9c60ee-de58-41ce-9a36-c83b828bd0aa/colors_and_type.css`
  - `_ds/aivo-learning-design-system-ef9c60ee-de58-41ce-9a36-c83b828bd0aa/styles.css`
  - `_ds/aivo-learning-design-system-ef9c60ee-de58-41ce-9a36-c83b828bd0aa/_ds_bundle.js`
- Google Font: `https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap`
- Images:
  - `apps/web/public/assets/aivo-logo-purple.png` — alt `"AIVO Learning"`, height 24px (rail header).
  - `apps/web/public/assets/aivo-logo-white.png` — alt `"AIVO"`, height 18px (in-screen top bar).

### 1.2 Global CSS (inline `<style>`)
- `body { margin:0; background:#EEF1F6; font-family:'Inter', system-ui, sans-serif; color:#1E293B; }`
- `a { color:#6D28D9 }` / `a:hover { color:#5B21B6 }`
- `button { font-family:inherit; cursor:pointer }`
- `button:focus-visible { outline:3px solid #7C3AED; outline-offset:2px }`
- High-contrast QA mode (`[data-hc="1"]` on the screen node):
  - `[data-el="card"]` → `border:2px solid #0F172A !important; box-shadow:none !important; background:#FFFFFF !important;`
  - `[data-el="soft"]` → `background:#FFFFFF !important; border:2px solid #0F172A !important;`
- Hit-target QA mode (`[data-ht="1"]`): every `[data-hit="1"]` element gets `outline:2px dashed #E11D48 !important; outline-offset:2px;` (visual audit of tappable controls; interactive controls carry `min-height` 32–48px inline).

### 1.3 Core palette (used throughout; all hex verbatim)
- Primary purple: `#7C3AED` (CTAs, active dots), hover `#6D28D9`, deep `#5B21B6`, light bg `#EDE9FE`, borders `#DDD6FE` / `#C4B5FD`, link `#6D28D9`, indigo accent `#A5B4FC`.
- Ink/dark: `#1A1A2E` (top bar, bulk toolbar, toast), headings `#0F172A`, body `#334155` / `#475569`, muted `#64748B`, faint `#94A3B8`.
- Surfaces: page `#EEF1F6`, device screen `#FAFAFC`, cards `#FFFFFF`, soft `#F8FAFC`, nav `#FCFCFD`, borders `#E2E8F0`, hairline `#F1F5F9`, input border `#CBD5E1`.
- Success: text `#047857`, bg `#ECFDF5`, border `#A7F3D0`, dot `#10B981`, deep bg `#D1FAE5`, compare-new bg `#F5FBF7`.
- Warning: text `#92400E`, bg `#FFFBEB`, border `#FDE68A`, dot/amber `#F59E0B`, orange band bg `#FFF7ED`, border `#FED7AA`, deep text `#7C2D12` / `#9A3412`.
- Offline amber: text `#8A5A00`, bg `#FFF7E6`, border `#F4D9A6`.
- Danger: text `#B91C1C` / `#991B1B`, bg `#FEF2F2`, border `#FECACA`, dot `#EF4444`, QA outline `#E11D48`.
- Info/cyan: text `#0E7490`, bg `#ECFEFF`, border `#A5F3FC`, agent gradient `linear-gradient(135deg,#7C3AED,#0891B2)`.
- Neutral pills: text `#475569`/`#334155`, bg `#F1F5F9`, border `#CBD5E1`/`#E2E8F0`; disabled button bg `#CBD5E1` text `#64748B`.
- Paper/import mock: bg `#FBF6EC`, border `#E7DFD4`, bars `#D8CFC0` / `#E4DCCE`, thumb text `#8A847C`.
- Browser-chrome traffic lights: `#FCA5A5`, `#FDE68A`, `#86EFAC`; frame border `#E9E2D9`.

### 1.4 Typography
Family: Inter (fallback `system-ui, sans-serif`); monospace accents: `ui-monospace, monospace` (route pill, URL bar, "Detailed state" value). Weights used: 400–800. Recurring sizes: h1 20px/800 (home) or 18px/800 (sub-screens) or 17px/800 (perm card); section headers 12px/800; card titles 13–14px/800; body 12.5px/600; meta 11.5px/600; micro 11px/600–800; overline 10.5px/700–800 uppercase with `letter-spacing:0.04–0.08em`; KPI value 22px/800; toast 13.5px/700.

### 1.5 Radii & spacing conventions
- Cards 14px (some 12px/16px); soft boxes 10–12px; inputs 10px; pills/buttons `999px`; nav item 9–10px; device frame 14px (phone 34px); agent sheet top radius `20px 20px 0 0`; evidence tiles 9–10px; import page mock 10px, highlight 6px, thumbs 6px, agenda number chips 6px, agent icon 10px.
- Content padding `var(--pad)`: 22px (default) / 14px (narrow). Card padding ≈ 12–16px; stack gaps 8–14px.
- Button heights: primary CTA `min-height:44px` (activation 48px), secondary 38–40px, tab 44px, chips 36px, small links 32px.

---

## 2. Control rail (prototype-only left sidebar, 264px)

`aside` — `width:264px; background:#FFFFFF; border-right:1px solid #E2E8F0; display:flex; flex-direction:column`.

Header (padding `16px 16px 12px`, bottom border `#F1F5F9`): purple logo image + caption `"W4 — Staff, school & provider IEP platform"` (12px/600 `#64748B`).

Group headers: 10.5px/700, `letter-spacing:0.08em`, `#94A3B8`, uppercase. Rail nav item style `item(label, active)`: full-width left-aligned button, 13px, radius 9px, padding `7px 10px`, margin `1px 0`; active → `background:#EDE9FE; color:#5B21B6; font-weight:700`; inactive → transparent, `#334155`, weight 500; hover `background:#F5F3FF`.

Chip style `chip(on)`: pill 999px, padding `6px 11px`, 12px/700; ON → border `1.5px solid #7C3AED`, bg `#EDE9FE`, color `#5B21B6`; OFF → border `1.5px solid #E2E8F0`, bg `#FFFFFF`, color `#475569`.

Footer (11px `#94A3B8`, top border `#F1F5F9`): `"One IA over the canonical data model. AI drafts; humans decide. Sample caseload data."`

### 2.1 Group "Role homes" (each sets `{screen: <key>, role: <key>}`)
| Rail label | state |
|---|---|
| `1 · Case manager` | `screen:"cm", role:"cm"` |
| `2 · Teacher` | `screen:"teacher", role:"teacher"` |
| `3 · Provider` | `screen:"provider", role:"provider"` |
| `4 · School SPED lead` | `screen:"sped", role:"sped"` |
| `5 · District admin` | `screen:"district", role:"district"` |

### 2.2 Group "Case workspace — Jordan M."
| Rail label | state |
|---|---|
| `6 · Overview` | `screen:"case", tab:"overview"` |
| `Plan` | `screen:"case", tab:"plan"` |
| `12 · Goals & evidence` | `screen:"case", tab:"progress"` |
| `16 · Team & decisions` | `screen:"case", tab:"team"` |
| `22 · History & notices` | `screen:"case", tab:"history"` |
| `24 · Contextual Agent` | `screen:"case", agent:true` (active-highlight when `screen==="case" && agent`) |

### 2.3 Group "Create & author"
| Rail label | state |
|---|---|
| `7 · Create or import` | `screen:"chooser"` |
| `8 · Import review` | `screen:"import"` |
| `9 · Readiness` | `screen:"readiness"` |
| `10 · Present levels` | `screen:"author", authStep:1` |
| `11 · Goal authoring` | `screen:"author", authStep:2` |

### 2.4 Group "Decide & activate"
| Rail label | state |
|---|---|
| `15 · Meeting workspace` | `screen:"meeting"` |
| `17 · Consent` | `screen:"consent"` |
| `18 · Signature` | `screen:"signature"` |
| `19 · Activation readiness` | `screen:"activate"` |
| `22 · Version compare` | `screen:"compare"` |
| `25 · Permission denied` | `screen:"perm"` |

(Note: rail numbers `22` appear twice — "22 · History & notices" and "22 · Version compare" — verbatim from source; numbers 13, 14, 20, 21, 23 are unused in this file.)

### 2.5 "Device" chips (`{dev: key}`)
| Label | key | w×h | kind |
|---|---|---|---|
| `Web 1440` | `web1440` | 1440×900 | web |
| `Tab landscape` | `tabL` | 1194×834 | tab |
| `Tab portrait` | `tabP` | 834×1100 | tab |
| `Phone 390` | `ph390` | 390×844 | ph |

### 2.6 "Data & recovery states" chips (`{dstate: key}`)
| Label | key |
|---|---|
| `Saved` | `saved` |
| `Saving` | `saving` |
| `Offline` | `offline` |
| `Upstream down` | `unavailable` |
| `Conflict` | `conflict` |
| `Stale version` | `stale` |
| `Session expired` | `expired` |
| `Read-only` | `readonly` |

### 2.7 "Accessibility QA" chips (toggles)
| Label | state |
|---|---|
| `High contrast` | toggles `hc` |
| `48px hit targets` | toggles `ht` |

---

## 3. State machine (DCLogic `Component.state`)

Initial state:
```js
{ screen:"cm", role:"cm", tab:"overview", dev:"web1440", agent:false, stTech:false,
  authStep:2, dstate:"saved", signed:false, bulk:false, sel:{}, hc:false, ht:false,
  toast:"", canvasW:1100 }
```

- `canvasW` measured on mount/resize from `main.clientWidth - 60`; render scale = `min(1, canvasW / deviceWidth)` applied via `transform:scale()` on the device inner frame.
- `say(t)`: sets `toast` and clears it after **3400 ms** (single timer, replaced on each call).
- Derived flags: `isWeb = kind==="web"`, `narrow = w<700` (only Phone 390), `wide = w>=1100` (Web 1440 + Tab landscape; Tab portrait 834 is neither narrow nor wide).
- `isHome = screen ∈ {cm, teacher, provider, sped, district}`.
- `bulkable = role==="sped"` (bulk select only on SPED home).
- `signed` (signature screen), `stTech` (status-details disclosure), `sel` (map of selected home-queue row indices).
- Device frame: outer `width:(w*scale) height:(h*scale)`, inner `width:w; height:h; transform:scale(scale); transform-origin:top left; background:#FAFAFC; border-radius:34px (phone) / 14px (else); box-shadow:0 24px 60px rgba(26,26,46,0.16); border:1px solid #E2E8F0`.
- Screen node: `data-el="screen"`, `data-hc` = `"1"|"0"` from `hc`, `data-ht` from `ht`, CSS var `--pad:` `14px` (narrow) / `22px` (else).

### 3.1 Screen registry — labels & routes (`SCR`)
Breadcrumb above frame shows `{{screenLabel}} · {{devLabel}}` (devLabel = `"<label> · <w>×<h>"`, e.g. `Web 1440 · 1440×900`) and a mono route pill `{{routeLine}}`. On web device, a browser-chrome bar shows three traffic-light dots and URL `aivo.app{{routeLine}}` in a `#F1F5F9` pill.

| screen key | screenLabel | route |
|---|---|---|
| `cm` | `Case-manager caseload` | `/staff/caseload` |
| `teacher` | `Teacher evidence queue` | `/staff/teacher` |
| `provider` | `Provider schedule & service log` | `/staff/provider` |
| `sped` | `School SPED work queues` | `/staff/school` |
| `district` | `District oversight` | `/staff/district` |
| `case` | `Learner IEP workspace` | `/staff/iep/jordan-m` |
| `chooser` | `Create or import` | `/staff/iep/new` |
| `import` | `Import source review` | `/staff/iep/import/rev_88` |
| `readiness` | `Readiness & evidence requirements` | `/staff/iep/jordan-m/readiness` |
| `author` | `Authoring` | `/staff/iep/jordan-m/edit` |
| `meeting` | `Meeting workspace` | `/staff/iep/jordan-m/meetings/m_12` |
| `consent` | `Consent tracking` | `/staff/iep/jordan-m/consent` |
| `signature` | `Signatures` | `/staff/iep/jordan-m/signatures` |
| `activate` | `Activation readiness` | `/staff/iep/jordan-m/activate` |
| `compare` | `Version comparison` | `/staff/iep/jordan-m/versions/compare` |
| `perm` | `Permission denied` | `/staff/iep/casey-r` |

### 3.2 Roles (`ROLES` — [roleTitle, person, org, homeTitle, homeSub])
| key | title | person | org (roleOrg) | homeTitle | homeSub |
|---|---|---|---|---|---|
| `cm` | `Case Manager` | `R. Alvarez` | `Maple Elementary` | `Good morning, Rosa` | `8 learners · 3 need action this week` |
| `teacher` | `Teacher — Gr 4` | `D. Chen` | `Maple Elementary` | `Good morning, David` | `5 learners with IEP roles in your classes` |
| `provider` | `Speech-Language Pathologist` | `K. Osei` | `District SLP team` | `Good morning, Kwame` | `Today: 6 sessions across 2 schools` |
| `sped` | `School SPED Lead` | `M. Ruiz` | `Maple Elementary` | `This week at Maple` | `42 active plans · 4 meetings` |
| `district` | `District Administrator` | `A. Byrd` | `Lakeside USD` | `District compliance` | `9 schools · data freshness varies` |

Top-bar right shows `"{person} · {title}"` (`roleTitle`, 11.5px/600 `#94A3B8`) and a 30px circle avatar `#7C3AED` with white 11.5px/800 initials (`roleInit` = first letters of person's name, max 2, e.g. `RA`).

### 3.3 In-screen top app bar (all screens)
`background:#1A1A2E; padding:8px 16px; gap:12px`: white AIVO logo (18px) · pill `IEP Workspace` (11px/700 `#A5B4FC` on `rgba(124,58,237,0.35)`, radius 999px, padding 3px 10px) · spacer · roleTitle · avatar.

### 3.4 Data-state banner (`DST` — [banner, banBg, banBc, banC, banAct])
Rendered under the top bar on EVERY screen when non-empty; `role="alert"`; `border-bottom:1.5px solid {banBc}`; 12.5px/700 text; optional action button (pill, white bg, `1.5px solid {banBc}`, 12px/800, colored text, min-height 36px).

| dstate | banner text (verbatim) | bg | border | text | action label |
|---|---|---|---|---|---|
| `saved` | *(no banner)* | — | — | — | — |
| `saving` | `Saving…` | `#FFFBEB` | `#FDE68A` | `#92400E` | — |
| `offline` | `📴 Offline — reads are available; edits queue and sync when you reconnect.` | `#FFF7E6` | `#F4D9A6` | `#8A5A00` | — |
| `unavailable` | `Progress service is unavailable — goal measurements can't refresh. Showing last good data from 7:05 AM.` | `#FFF7E6` | `#F4D9A6` | `#8A5A00` | `Retry` |
| `conflict` | `S. Kim saved a newer version of Goal 2 while you were editing. Your text is preserved.` | `#FEF2F2` | `#FECACA` | `#991B1B` | `Review both versions` |
| `stale` | `This draft references version 2, but version 3 is now current. Refresh to continue safely.` | `#FEF2F2` | `#FECACA` | `#991B1B` | `Refresh draft` |
| `expired` | `Your session expired after 30 minutes of inactivity. Unsaved work was kept locally.` | `#F1F5F9` | `#CBD5E1` | `#334155` | `Sign back in` |
| `readonly` | `Read-only — version 2 is active and locked. Changes require an amendment.` | `#F1F5F9` | `#CBD5E1` | `#334155` | `Start amendment` |

Banner action (`banGo`) toasts by dstate:
- unavailable → `Retrying the progress feed…`
- conflict → `Merge view: your text vs S. Kim's — pick per field`
- stale → `Draft rebased onto version 3 — re-check goals`
- expired → `Sign-in sheet opens; local work restores after`
- readonly → `Amendment flow opens — scoped changes only`
- (fallback) → `OK`

### 3.5 Save chip (case-workspace header, `saveMap`)
Pill 11px/800, padding 4px 11px, `role="status"` wrapper:
| dstate | text | color | bg | border |
|---|---|---|---|---|
| `saved` (and any unmapped state: `unavailable`,`conflict`,`stale`,`expired` fall back to saved) | `✓ Saved` | `#047857` | `#ECFDF5` | `#A7F3D0` |
| `saving` | `Saving…` | `#92400E` | `#FFFBEB` | `#FDE68A` |
| `offline` | `📴 Offline` | `#8A5A00` | `#FFF7E6` | `#F4D9A6` |
| `readonly` | `🔒 Read-only` | `#334155` | `#F1F5F9` | `#CBD5E1` |

### 3.6 Toast
Fixed, `bottom:22px`, centered, `role="status"`; `background:#1A1A2E; color:#FFF; border-radius:999px; padding:11px 20px; font-size:13.5px; font-weight:700; box-shadow:0 10px 30px rgba(26,26,46,0.35); z-index:50; max-width:80vw`. Auto-dismiss 3400 ms.

### 3.7 Shared style factories
- Avatar `avc(bg,c)`: 34px circle, 11.5px/800.
- Phase pill `phasePill(c,bg)`: 10.5px/800, radius 999, padding 2px 8px, nowrap.
- Due pill `duePill(urgent)`: 11px/800, padding 3px 10px; urgent → `#B91C1C` on `#FEF2F2` border `#FECACA`; else `#475569` on `#F1F5F9` border `#E2E8F0`.
- Tag pill `tagP(c,bg,bc)`: 10.5px/800, border 1px, radius 999, padding 2px 9px, nowrap.
- Status dot `dotc(c)`: 9px circle.
- KPI card: white, border `#E2E8F0`, radius 14, padding 12px 14px, left-aligned column, min-height 64; value 22px/800 in per-KPI color; label 12px/700 `#475569`; optional note 11px/600 `#94A3B8`. Default KPI click → toast `Filters the queue below`.

---

## 4. Role home screens (`sHome`; screens 1–5)

Layout (top→bottom inside scroll area, `max-width:1120px`, centered, gap 14px):
1. **Header row**: `h1` = homeTitle (20px/800 `#0F172A`), homeSub (12.5px/600 `#64748B`), right-aligned meta `"Data as of today 7:05 AM · {roleOrg}"` (11.5px/600 `#94A3B8`).
2. **KPI grid**: `grid-template-columns:` `repeat(4,1fr)` (default) / `1fr 1fr` (narrow). 4 KPI cards (clickable).
3. **Queue header**: `h2` queueTitle (14px/800), queueSub (12px/600 `#64748B`); on SPED home only, a `Select` toggle button (see §4.4).
4. **Queue rows** (cards, gap 8px): white card radius 14, padding 12px 14px; row = [optional checkbox (SPED bulk mode)] + 34px avatar (initials, per-row colors) + main block (name 13.5px/800 + phase pill; `what` 12px/600 `#475569`; `why` 11.5px/600 `#94A3B8`) + right column (due pill + owner 11px/600 `#94A3B8`) + purple CTA pill button (44px min-height, `#7C3AED`→hover `#6D28D9`, 12.5px/800, label = `act`).
5. **Optional bulk toolbar** (SPED only, sticky bottom; see §4.4).
6. **Optional dashed note** (`data-el="soft"`, `#F8FAFC` bg, `1px dashed #CBD5E1`, radius 12, 12px/600 `#64748B`).

### 4.1 Case manager home (`cm`, route `/staff/caseload`)
KPIs: `3` `Need action this week` (#B91C1C) · `1` `Awaiting family` (#92400E) · `2` `Meetings in 7 days` (#5B21B6) · `8` `Caseload` (#334155).
Queue title `Next actions`, sub `ordered by due date — one owner each`. Rows:
1. `JM` **Jordan Mills** — phase `Team review` (purple #5B21B6/#EDE9FE) — what: `2 team comments outstanding on draft v3` — why: `Blocks consent request · S. Kim (OT) + D. Chen (teacher)` — due `Due Fri Aug 28` (urgent) — owner `You own the nudge` — CTA `Open case` → `{screen:"case", tab:"overview"}`.
2. `PT` **Priya Tan** — phase `Consent pending` (#92400E/#FFFBEB) — `Parent consent requested Aug 22 — no response` — `Reminder scheduled Aug 29 · family prefers evening calls` — due `Waiting 3 days` — owner `Family action` — CTA `View consent` → `{screen:"consent"}`.
3. `LW` **Liam Walsh** — phase `Active` (#047857/#ECFDF5) — `Progress report due for 2 reading goals` — `Quarterly cycle · last data 11 days old` — due `Due Sep 2` — owner `You + D. Chen` — CTA `Open goals` → `{screen:"case", tab:"progress"}`.
4. `AR` **Ava Reyes** — phase `Evidence` (#0E7490/#ECFEFF) — `Reevaluation evidence window opens` — `Reeval due Nov 14 · start 60 days ahead` — due `Opens Sep 15` — owner `You` — CTA `Plan evidence` → `{screen:"readiness"}`.
Note: none.

### 4.2 Teacher home (`teacher`, route `/staff/teacher`)
KPIs: `4` `Observations requested` (#B91C1C) · `2` `Goals need progress data` (#92400E) · `1` `Team comment requested` (#5B21B6) · `Thu` `Next meeting (Jordan M.)` (#334155).
Queue title `Evidence queue`, sub `fast entry — 60 seconds per observation`. Rows:
1. `JM` **Jordan Mills** — `Comment due` (purple) — `Draft v3 asks for your classroom input on reading goal` — `Your last observation: “tracks with finger, loses place on long lines”` — `Due Fri` (urgent) — `You` — CTA `Add comment` → case overview.
2. `LW` **Liam Walsh** — `Active` (green) — `Weekly fluency probe not yet logged` — `Goal: 105 wcpm by March · accommodation: line reader` — `This week` — `You` — CTA `Log probe` → case progress tab.
3. `AR` **Ava Reyes** — `Accommodations` (cyan) — `New seating + noise accommodation starts Monday` — `Check the classroom setup card` — `Before Mon` — `You` — CTA `View card` → case plan tab.
Note: `Accommodations for your classes are summarized on each learner's plan tab — no digging through documents.`

### 4.3 Provider home (`provider`, route `/staff/provider`)
KPIs: `6` `Sessions today` (#5B21B6) · `2` `Notes not yet written` (#B91C1C) · `38/40` `Minutes delivered this week` (#047857, note `vs prescribed`) · `1` `Make-up owed` (#92400E).
Queue title `Today's schedule`, sub `tap a session to log service + goal-linked evidence`. Rows:
1. `JM` **Jordan Mills · 9:00** — `Speech 30 min` (purple) — `Articulation /r/ — goal-linked` — `Prescribed 2×30 weekly · delivered 1 of 2 this week` — `In 20 min` (urgent) — owner `Room 8` — CTA `Start note` → toast `Quick service note: minutes, goal link, observation — 45 seconds`.
2. `PT` **Priya Tan · 10:00** — `Missed Mon` (red #B91C1C/#FEF2F2) — `Make-up session — reason logged: assembly` — `Make-up obligation tracked until delivered` — `Today` — `Room 8` — CTA `Deliver make-up` → toast `Session started — timer optional, minutes logged on save`.
3. `LW` **Liam Walsh · 1:15** — `Co-treat` (cyan) — `Joint session with OT (S. Kim)` — `Both providers log their own minutes` — `1:15 PM` — `OT room` — CTA `View plan` → case overview.
Note: `Partial sessions log a reason (5 options) — delivered minutes stay honest against prescribed minutes.`

### 4.4 School SPED lead home (`sped`, route `/staff/school`) — the only bulk-capable home
KPIs: `4` `Meetings this week` (#5B21B6) · `2` `Overdue deadlines` (#B91C1C) · `3` `Missing consent` (#92400E) · `5` `Unsigned versions` (#92400E).
Queue title `Work queues`, sub `school-wide · click through to the owning case`. Rows (emoji "initials"):
1. `⏰` **Overdue: annual reviews** — phase `2 cases` (red) — `R. Diaz (12 days) · M. Okafor (3 days)` — `Both have drafts in team review — bottleneck is comments` — `Overdue` (urgent) — owner `CMs: Alvarez, Novak` — CTA `Open queue` → case overview.
2. `✍️` **Unsigned versions** — `5 cases` (amber) — `3 waiting on staff lines, 2 on family` — `Oldest: 9 days · signature ≠ consent, both tracked` — `This week` — `Various` — CTA `Open queue` → `{screen:"signature"}`.
3. `🔀` **Pending transfer in** — `1 case` (cyan) — `Records received from Ridgeview — import queued` — `Assign a case manager to start review` — `New` — `You assign` — CTA `Assign CM` → toast `Assignment sheet: staff caseload counts shown before you pick`.
4. `📊` **Progress reports due** — `12 goals` (purple) — `Quarter ends Sep 5 — 12 goals lack fresh data` — `6 owners notified · evidence gaps flagged on each goal` — `Sep 5` — `Teachers + providers` — CTA `Open queue` → case progress tab.
Note: `Staff workload view shows caseload per person before you reassign — no silent overloading.`

**Bulk selection** (`bulkBtn` shown only when `isHome && role==="sped"`):
- Toggle button label: `Select` (off) / `Done selecting` (on); `aria-pressed`; style off = white/`#E2E8F0` border/`#475569`; on = `#EDE9FE` bg / `#7C3AED` border / `#5B21B6`. Toggling clears `sel`.
- In bulk mode each row gains a leading 30×30 `role="checkbox"` button (`aria-checked`, `aria-label="Select {name}"`), radius 9; unchecked: `2px solid #CBD5E1`, white; checked: `#7C3AED` bg/border, white `✓` (14px/800).
- Sticky bulk toolbar (`role="toolbar"`, `aria-label="Bulk actions"`, `position:sticky; bottom:10px`, bg `#1A1A2E`, radius 16, shadow `0 12px 30px rgba(26,26,46,0.35)`): `"{N} selected"` (12.5px/800) + buttons:
  - `Assign case manager` (purple CTA) → toast `Assignment sheet for {N} queue(s): staff workload shown before you confirm`, or `Select at least one row first` if none.
  - `Send reminders` (outline `1.5px solid rgba(255,255,255,0.4)`, transparent, white) → toast `Reminders drafted for {N} queue(s) — you review before send`, or `Select at least one row first`.
  - `Cancel` (borderless, `#94A3B8`) → exits bulk mode.

### 4.5 District admin home (`district`, route `/staff/district`)
KPIs: `92%` `Plans in compliance` (#047857, note `9 schools`) · `14` `Reviews due in 30 days` (#92400E) · `3` `Schools with stale data` (#B91C1C, note `no sync > 7 days`) · `87%` `Progress-report completion` (#334155).
Queue title `Cross-school signals`, sub `aggregates only — drill into a school for cases`. Rows:
1. `RV` **Ridgeview Elementary** — `Data stale` (red) — `No evidence sync for 9 days — service logs missing` — `Data freshness affects every goal trend at this school` — `Investigate` (urgent) — owner `Site lead: J. Park` — CTA `Contact site` → toast `Opens site-lead contact + sync diagnostics`.
2. `ML` **Maple Elementary** — `Consent lag` (amber) — `3 consents pending > 10 days` — `Median district consent time: 4 days` — `Trend` — owner `SPED lead: M. Ruiz` — CTA `View school` → `{screen:"sped", role:"sped"}`.
3. `—` **Service-delivery risk** — `Unavailable` (gray #64748B/#F1F5F9) — `Provider minutes feed is down — risk index not computed` — `Shown as unavailable, never as zero` — `Since 6 AM` — owner `Data team` — CTA `Status page` → toast `Upstream status: provider-minutes feed — incident open`.
Note: `District view never fabricates: unavailable feeds show as “Unavailable,” with the last-good timestamp.`

---

## 5. Learner IEP workspace (`case`, route `/staff/iep/jordan-m`) — screens 6, Plan, 12, 16, 22, 24

### 5.1 Case header (white bar, border-bottom `#E2E8F0`)
- 38px avatar `JM` (`#EDE9FE` bg / `#5B21B6`).
- Name `Jordan Mills` (14.5px/800) · meta `Grade 4 · Maple Elementary · CM: R. Alvarez` (11.5px/600 `#475569`).
- Second row: phase pill `Team review` (`phaseLabel`; 11px/800 `#5B21B6` on `#EDE9FE`) · `Version 3 (draft) · effective — pending · annual review Mar 12, 2027 · reeval Sep 2028` (11px/600 `#64748B`) · underlined link-button `Status details` (11px/800 `#6D28D9`, `aria-expanded`) toggling `stTech`.
- Right: save chip (§3.5), `role="status"`.

### 5.2 Status-details disclosure (`stTech`, bg `#F8FAFC`)
Three spans (12px/600 `#475569`):
- `Detailed state: ` **`Team review — awaiting 2 comments`** (mono, 700).
- `To enter Consent & signatures: ` **`all team comments in`** ` (blocking) · ` **`PT evidence linked`** ` (blocking) · ` **`meeting minutes attached`** ` (recommended)`.
- Green (`#047857`): `Done: present levels ✓ · goals drafted ✓ · services proposed ✓`.

### 5.3 Next-action bar (always visible on case; bg `#FFF7ED`, border-bottom `1.5px solid #FED7AA`)
- Overline `NEXT ACTION` (11px/800, letter-spacing 0.05em, `#9A3412`, uppercase in CSS via `text-transform`; source text `Next action`).
- `naText`: `Collect 2 outstanding team comments on draft v3` (12.5px/700 `#7C2D12`).
- Meta: `Owner: R. Alvarez · due Fri Aug 28 · blocked by: S. Kim (OT), D. Chen (teacher)` (11.5px/600 `#9A3412`).
- Buttons: primary `Nudge reviewers` (purple pill, 40px) → toast `Reminders sent with the exact sections awaiting comment`; secondary `Request help` (white pill, `1.5px solid #FED7AA`, `#9A3412`) → toast `Escalation note drafts to M. Ruiz (SPED lead) — you review before send`.

### 5.4 Tab strip (white, horizontal scroll)
Tabs (id → label; on narrow devices label truncates to **first word**): `overview` → `Overview`; `plan` → `Plan`; `progress` → `Progress & Evidence` (narrow: `Progress`); `team` → `Team & Decisions` (narrow: `Team`); `history` → `History & Notices` (narrow: `History`). Active tab: weight 800, color `#5B21B6`, `border-bottom:2.5px solid #7C3AED`, `aria-current="page"`; inactive weight 600 `#64748B`. Right-aligned toggle `✦ IEP Agent` (`aria-pressed`; active state colored like a tab: `#5B21B6` + purple underline).

### 5.5 Overview tab (`tab:"overview"`; max-width 980px)
1. **Lifecycle card** — title `Lifecycle` (12px/800). Horizontal pill row, phases: `Evidence`, `Drafting`, `Team review`, `Consent & signatures`, `Active & monitoring`, `Amendment / history`. Current index = 2 (`Team review`). Completed pills: `#ECFDF5` bg/`#047857`/border `#A7F3D0`, dot `#A7F3D0`+`#047857` showing `✓`. Current: `#EDE9FE`/`#5B21B6`/border `1.5px solid #C4B5FD`, weight 800, dot `#7C3AED` white showing the number. Future: `#F8FAFC`/`#94A3B8`/border `#E2E8F0`, numbered dots `#E2E8F0`/`#94A3B8`.
2. **Blockers & waiting on** card (title 12px/800) — rows (12.5px/600 `#334155`, 9px dot, right tag 11px/700 `#94A3B8`):
   - dot `#EF4444` — `OT comment on Goal 2 (S. Kim)` — `Blocking · asked Aug 21`
   - dot `#EF4444` — `Teacher comment on reading goal (D. Chen)` — `Blocking · asked Aug 21`
   - dot `#F59E0B` — `PT observation for Goal 3` — `Non-blocking · improves evidence`
   - dot `#94A3B8` — `Meeting minutes attachment` — `Recommended`
3. **Team** card — header with link-button `All decisions →` → `{tab:"team"}`. Rows (avatar + `{name} · {role}` + tag pill):
   - `RA` `R. Alvarez` · `Case manager` — tag `Owner` (purple pill #5B21B6/#EDE9FE/#DDD6FE; avatar #EDE9FE/#5B21B6)
   - `DC` `D. Chen` · `Gr 4 teacher` — `Comment due` (red pill; avatar #FEF2F2/#B91C1C)
   - `SK` `S. Kim` · `OT` — `Comment due` (red; avatar #FEF2F2/#B91C1C)
   - `KO` `K. Osei` · `SLP` — `Commented ✓` (green; avatar #ECFDF5/#047857)
   - `TM` `T. Mills` · `Parent` — `Reviewing draft` (amber; avatar #FFFBEB/#92400E)
4. **Upcoming meeting** card — `Upcoming meeting` / `Annual review planning · Thu Sep 3, 3:30 PM · Room 112 + video` (13px/700 `#334155`) / `5 of 7 confirmed · agenda drafted · evidence packet 80% assembled` (12px/600 `#64748B`) / button `Open meeting workspace` (pill, `#F5F3FF` bg, `1.5px solid #DDD6FE`, `#5B21B6`) → `{screen:"meeting"}`.
5. **Recent activity** card — rows (`when` `#94A3B8` + text `#475569`):
   - `2h ago` — `K. Osei added a service note linked to Goal 1`
   - `Yesterday` — `Agent draft of present levels accepted with edits by R. Alvarez`
   - `Aug 21` — `Comment requests sent to D. Chen and S. Kim`
   - `Aug 20` — `T. Mills opened the draft in the family portal`
6. **Parent-action callout** (soft, `#F5F3FF` bg, `1.5px solid #DDD6FE`, radius 14): `Parent action: T. Mills has a draft-review request open since Aug 20.` (12.5px/700 `#5B21B6`) + button `Send gentle reminder` → toast `Reminder queued for tomorrow 8 AM — family prefers mornings`.

Cards 2+3 and 4+5 sit in a two-column grid (`1fr 1fr`; `1fr` on narrow).

### 5.6 Plan tab (`tab:"plan"`; 5 section cards, max-width 980px)
Each card: title (13px/800) + tag pill + right action button (white pill 38px, `1.5px solid #E2E8F0`, 11.5px/800 `#475569`) + body (12.5px/600 `#475569`, line-height 1.55) + optional evidence line (11.5px/600 `#94A3B8`).

1. **Present levels** — tag `Updated Aug 19` (green) — body: `Reading: decodes accurately, 62 wcpm (25th pct), strong comprehension when read aloud. Writing: ideas outpace transcription. Self-advocacy is a strength.` — ev: `Evidence: fall benchmark, 12 weekly probes, teacher observation (Aug 12)` — action `Edit section` → `{screen:"author", authStep:2}` *(note: goes to step index 2 = Goals, verbatim from source)*.
2. **Goals (3)** — tag `1 needs frequency` (amber) — body: `Reading fluency · Written expression · Self-regulation. Each goal carries baseline → target, method, and evidence links.` — action `Open goals` → `{tab:"progress"}`.
3. **Accommodations (6)** — tag `Active` (green) — body: `Extended time (1.5×) · line reader · preferential seating · noise-reducing headphones · breaks on request · read-aloud for directions.` — ev: `Effectiveness noted on 3 of 6 (see Progress tab)` — action `Edit list` → `{screen:"author", authStep:4}`.
4. **Services** — tag `Proposed change in v3` (purple) — body: `Reading intervention 4×30 min/wk (small group) · Speech 2×30 · OT consult monthly. V3 proposes +1 reading session.` — ev: `Delivered minutes tracked against prescription — see provider log` — action `Edit services` → `{screen:"author", authStep:5}`.
5. **Placement & transition** — tag `No change` (neutral #475569/#F1F5F9/#E2E8F0) — body: `General education with pull-out intervention (83% in gen-ed). Transition planning: not yet applicable (age 9).` — action `View` → toast `Placement rationale + LRE statement open`.

### 5.7 Progress & Evidence tab (`tab:"progress"`; max-width 980px)
Header row: `Goals & evidence` (12px/800) · `3 goals · evidence map updated 2h ago · sources: classroom probes, service notes, i-Ready` (11.5px/600 `#64748B`) · right button `Progress reports` → toast `Quarterly report builder: pulls only goals with sufficient fresh data; thin goals flagged`.

Stat tiles: grid `repeat(6,1fr)` (default) / `1fr 1fr` (narrow); soft tile bg `#F8FAFC`, radius 10, key 10.5px/700 `#94A3B8` uppercase, value 12.5px/800 (color per stat, default `#0F172A`).
Trend bars: 44px-tall bar row, each bar `flex:1; max-width:26px; border-radius:4px 4px 0 0; background:#7C3AED; height:{v}%` with `title="Week {i}: {v}"`; container `role="img"` with `aria-label={trendAria}`.
Missing-data callout: soft `#FFFBEB` bg, `1px solid #FDE68A`, 12px/700 `#92400E`.
Action buttons per goal: `＋ Add observation` (purple 40px), `Open evidence` (white outline), `Request more data` (white outline).

**Goal 1** — title `Goal 1 — Reading fluency: 105 wcpm with 96% accuracy on 4/5 weekly probes`; meta `Method: CBM probe · weekly · Baseline 62 wcpm (Sep 2026) · Target Mar 2027`; tag `On track` (green). Stats: `Baseline`=`62 wcpm`; `Current`=`78 wcpm` (#047857); `Target`=`105 wcpm`; `Latest evidence`=`2 days ago · probe`; `Data sufficiency`=`12 points · strong` (#047857); `Accommodation`=`Line reader · helps (+9)`. Trend: bars `[38,42,41,48,52,58,61,68]` (%, purple), aria `Rising trend over 8 weeks`, note `+16 wcpm over 8 weeks`. No missing callout. Toasts: obs → `Observation sheet: 60-second entry, auto-linked to Goal 1`; evid → `Evidence drawer: 12 probes, 2 observations, i-Ready fall`; req → `Request sent to D. Chen: one more probe before Sep 5 report`.

**Goal 2** — title `Goal 2 — Written expression: 4-sentence paragraph with graphic organizer, 3/4 rubric`; meta `Method: work-sample rubric · biweekly · Baseline 1/4 rubric (Sep 2026)`; tag `Awaiting evidence` (amber). Stats: `Baseline`=`1/4 rubric`; `Current`=`Awaiting evidence` (#92400E); `Target`=`3/4 rubric`; `Latest evidence`=`19 days ago` (#92400E); `Data sufficiency`=`3 points · thin` (#92400E); `Accommodation`=`Organizer · effect unknown`. No trend. Missing callout: `Data is older than the 14-day window. Two work samples are requested from D. Chen — not yet submitted. Current performance is shown as awaiting evidence, not 0%.` Toasts: obs → `Observation sheet opens for Goal 2`; evid → `Evidence drawer: 3 rubric scores, request log`; req → `Reminder sent to D. Chen (2nd request)`.

**Goal 3** — title `Goal 3 — Self-regulation: uses break card before escalation in 4/5 observed opportunities`; meta `Method: interval observation · weekly · Baseline not yet measured`; tag `Not yet measured` (neutral). Stats: `Baseline`=`Not yet measured` (#92400E); `Current`=`Not yet measured` (#92400E); `Target`=`4/5 opportunities`; `Latest evidence`=`None mapped` (#92400E); `Data sufficiency`=`0 points` (#B91C1C); `Accommodation`=`Break card · new`. No trend. Missing callout: `Evidence not mapped: PT/behavior observation was never scheduled. This blocks nothing legally but leaves the goal unmeasured — request below.` Toasts: obs → `First observation scheduled with behavior specialist`; evid → `Evidence drawer is empty — shows the request trail`; req → `Request created: baseline observation, owner R. Alvarez, due Sep 8`.

**Data rules encoded here** (implement as product rules): stale data (>14-day window) renders as "Awaiting evidence", never 0%; unmeasured baselines render "Not yet measured"; data sufficiency is a first-class per-goal stat; accommodation effectiveness is tracked per goal.

### 5.8 Team & Decisions tab (`tab:"team"`)
**Card 1 — `Decision pipeline — version 3`** (rows: dot + text 12.5px/700 + who 11.5px/600 `#94A3B8` + optional purple-tint action pill):
1. dot `#10B981` — `Draft v3 ready for team review` — `R. Alvarez · Aug 20` — no action.
2. dot `#F59E0B` — `Team comments (2 of 4 in)` — `due Aug 28` — action `Nudge` → toast `Gentle reminder sent to D. Chen and S. Kim`.
3. dot `#CBD5E1` — `Approvals — team sign-off on content` — `after comments` — no action.
4. dot `#CBD5E1` — `Parent consent — separate legal step` — `T. Mills` — action `View` → `{screen:"consent"}`.
5. dot `#CBD5E1` — `Signatures — each signer their own line` — `5 required` — action `View` → `{screen:"signature"}`.
Footer: `Consent and signatures are separate legal steps. Each signer sees only their own line.` (11.5px/600 `#94A3B8`).

**Card 2 — `Change requests & comments`**:
1. tag `Open` (amber) — `T. Mills: “Can reading practice include graphic novels?” (change request #14)` — action `Respond` → toast `Response drafts to family portal — human sends it`.
2. tag `Resolved` (green) — `K. Osei: adjust speech goal wording for articulation — adopted in v3` — action `View` → `{screen:"compare"}`.

### 5.9 History & Notices tab (`tab:"history"`)
**Card 1 — `Versions`** with right button `Compare v2 → v3` (purple-tint pill) → `{screen:"compare"}`. Rows (tag + text + when):
- `Draft` (purple) — `Version 3 — annual review draft (this workspace)` — `opened Aug 18`
- `Active` (green) — `Version 2 — signed & consented, in delivery` — `effective Mar 12, 2026`
- `Superseded` (neutral) — `Version 1 — initial IEP (imported from Ridgeview PDF)` — `Mar 2025 · archived`

**Card 2 — `Prior written notices`** with right button `Draft new notice` → toast `PWN drafting opens — Agent can draft, humans review and send`. Rows:
- pill `Delivered ✓` (green) — `PWN — proposed evaluation change · sent to T. Mills` — `Aug 12 · portal + print`
- pill `Draft` (amber) — `PWN — proposed service minute change (pending team review)` — `not sent`
Footer: `Audit history: 74 events · every read and edit of this case is logged`.

### 5.10 IEP Agent panel (`agent:true` on case; screen 24)
Placement: **wide** (≥1100: Web 1440, Tab landscape) → right column `width:300px; border-left:1px solid #E2E8F0; background:#FFFFFF`. **Not wide** (Tab portrait, Phone) → bottom sheet: `position:absolute; inset:auto 0 0 0; max-height:78%; z-index:9; border-radius:20px 20px 0 0; box-shadow:0 -12px 40px rgba(26,26,46,0.28)`.

- Header: 30px icon tile (gradient `#7C3AED→#0891B2`, `✦`) · title `IEP Agent` (13px/800) · subtitle `Drafts & suggests · never signs, consents, or activates` (10.5px/600 `#64748B`) · close `✕` (36px circle, `aria-label="Close agent"`).
- Task chips (8; index 4 pre-active — `#EDE9FE` bg, `#7C3AED` border, `#5B21B6` text; others white/`#E2E8F0`/`#475569`): `Summarize evidence`, `Find missing evidence`, `Draft present levels`, `Compare versions`, `Explain Goal 1 trend` (active), `Draft meeting agenda`, `Draft PWN`, `Create follow-up task`. Each → toast `Agent runs: {label} (cites version + freshness, or reports unavailable)`.
- Context box (soft): `Read: ` **`version 3 (draft)`** ` · data as of ` **`2h ago`** / `Missing: PT evidence for Goal 3 · latest i-Ready sync`.
- Body (12.5px/600, lh 1.6), verbatim: `Goal 1 trend, explained: Jordan gained +16 wcpm across 8 weeks (62→78). Growth accelerated after the line-reader accommodation began (week 4) — sessions with it average +9 wcpm vs without. Two probes were taken on days with a substitute teacher and scored lower; excluding them, the slope is steady. On the current slope, Jordan reaches ~101 wcpm by March — slightly under the 105 target.`
- Citation buttons (📎 prefix): `12 weekly probes · latest Aug 23` → toast `Probe series opens at the cited rows`; `i-Ready fall benchmark · Sep 2026` → toast `Benchmark opens`; `Line-reader accommodation log · 6 sessions` → toast `Accommodation log opens`.
- Amber suggestion box: `Proposed next action: request PT observation before drafting Goal 3 progress language.`
- Footer buttons: `Save as draft` (purple) → toast `Saved as draft note on Goal 1 (v3) — visible as “Agent draft, unreviewed”`; `Create task` → toast `Task created: schedule 1 extra probe in week of Sep 1 · owner D. Chen`; `Submit for team review` → toast `Recommendation submitted for team review — the team decides, not the Agent`.

---

## 6. Create & author screens

### 6.1 Chooser (`chooser`, `/staff/iep/new`, screen 7)
Centered column (max 720px). `h1`: `Start Jordan's IEP` (20px/800). 2×2 card grid (1-col narrow); cards: white, `1.5px solid #E2E8F0`, radius 16, padding 16, min-height 120, hover `border-color:#C4B5FD; box-shadow:0 6px 18px rgba(124,58,237,0.10)`; emoji 26px, label 14px/800, sub 12px/600 `#64748B`:
1. 📥 `Import an existing IEP` — `PDF or photos → reviewed extraction → draft. Nothing becomes a draft without human review.` → `{screen:"import"}`.
2. 🧾 `Create from collected evidence` — `Start from the evidence map — present levels draft from real data.` → `{screen:"readiness"}`.
3. 📝 `Start a new plan manually` — `Blank sections with the same completeness checks.` → `{screen:"author", authStep:2}`.
4. 📂 `Continue a saved draft` — `Jordan M. — v3 draft · last edited 2h ago by you.` → `{screen:"author", authStep:2}`.

### 6.2 Import review (`import`, `/staff/iep/import/rev_88`, screen 8)
Max 980px. Header: `h1` `Import review — Jordan's 2025 IEP.pdf` (18px/800) · `14 pages · scan quality good · extraction finished 9:41 AM` (12px/600 `#64748B`) · right chip `Autosaved ✓` (green pill).

Bulk-accept banner (soft, `#F5F3FF`, `1.5px solid #DDD6FE`): `9 high-confidence, low-risk items (accommodations & demographics) can be accepted together.` + purple button `Accept 9 items` → toast `9 low-risk items accepted — each individually logged in the audit trail`.

Two-column grid `300px 1fr` (narrow: `1fr`):
- **Left source card**: overline `Source · page 6` (11px/800 uppercase `#94A3B8`); mocked page (aspect-ratio 0.77, bg `#FBF6EC`, border `#E7DFD4`) with skeleton bars and a highlight block: `2px solid #7C3AED`, bg `rgba(124,58,237,0.08)`, label `highlighted: goal text` (10px/800 `#5B21B6`); thumbnail strip pages 1–5 (34×44, radius 6, `aria-label="Page N"`; page 3 active border `#7C3AED`, others `#E2E8F0`) → toast `Source viewer jumps to page {N}`.
- **Right extraction list** — items with category pill, confidence pill (rule: ≥90 green, ≥70 amber, else red), and per-item buttons [Accept-variant (green `#047857`)] `Edit` (white) `Reject` (white, `#B91C1C` text):
  1. cat `Goal` (purple pill) — conf `93% confident` (green) — text `Reading fluency: 90 wcpm with 95% accuracy by annual review (baseline 48 wcpm).` — accept label `Accept`.
  2. cat `Present level` (cyan pill #0E7490/#ECFEFF/#A5F3FC) — conf `88% confident` (amber) — `Jordan benefits from movement breaks and predictable routines; reads below grade-level fluency benchmarks.` — `Accept`.
  3. cat `Service` (green pill) — conf `71% — check minutes` (amber) — `Reading intervention 3×30 min weekly, small group. (Source table was skewed — verify “3×” vs “5×”.)` — `Accept as-is`.
  4. cat `Accommodation` (orange pill #92400E/#FFF7ED/#FED7AA) — conf `62% — low` (red) — `“Noise-red… headph…” — text partially illegible on page 9. Edit before accepting.` — `Accept anyway`.
  - Toasts: accept → `{cat} accepted → categorized into the draft (audit logged)`; edit → `Inline editor opens with the source region beside it`; reject → `{cat} rejected — kept in the audit trail, not in the draft`.
- Footer note: `A draft is created only after your review. Every accept/edit/reject is in the audit trail. Resume anytime — progress is saved.`
- CTA `Finish review → readiness check` (purple, 44px) → `{screen:"readiness"}`.

### 6.3 Readiness (`readiness`, `/staff/iep/jordan-m/readiness`, screen 9)
Max 760px. `h1` `Readiness — what the draft still needs`; sub `Blocking items stop the draft from entering team review. Recommended items strengthen it.` Item cards (dot + text 12.5px/700 + tag pill + optional purple-tint action):
1. dot `#10B981` — `Present levels drafted for reading + writing` — tag `Done` (green) — no action.
2. dot `#EF4444` — `Baseline data for Goal 3 (self-regulation)` — `Blocking` (red) — action `Request observation` → toast `Task created: baseline observation, due Sep 8`.
3. dot `#EF4444` — `Team comments (2 outstanding)` — `Blocking` (red) — action `Nudge` → toast `Reminders sent`.
4. dot `#F59E0B` — `Fresh work samples for Goal 2` — `Recommended` (amber) — action `Request` → toast `Request sent to D. Chen`.
5. dot `#F59E0B` — `Meeting minutes attached to draft` — `Recommended` (amber) — no action.

### 6.4 Authoring (`author`, `/staff/iep/jordan-m/edit`, screens 10 & 11)
**Section model** (`AUTH`, 8 steps, index 0–7): `Learner & team`, `Present levels`, `Goals`, `Accommodations`, `Services`, `Placement`, `Transition`, `Review & submit`.
Done rule (hardcoded): indices 0, 1, 3, 4, 6 are done (`i<2 || i===3 || i===4 || i===6`); 2 (Goals), 5 (Placement), 7 (Review & submit) are open. Current = `authStep` (rail sets 1 = Present levels, 2 = Goals; initial state is 2).

**Left section nav** (`authNavShow = !narrow`; width 212px, bg `#FCFCFD`, border-right):
- Overline `Step {authStep+1} of 8`.
- Items: 20px dot (current: `#7C3AED`/white; done: `#D1FAE5`/`#047857` with `✓`; else `#E2E8F0`/`#64748B` with number), name; current item bg `#EDE9FE` text `#5B21B6` weight 800; done text `#047857`; else `#64748B`; `aria-current="step"`. Click → `{authStep:i}`.
- Footer soft box: `Completeness: 5 of 8 sections done · 2 required fields open`.

**Narrow replacement** (`authNavHidden = narrow`): pill `Step {n} of 8 · {section name}` (purple pill) + right button `All sections` → toast `Section sheet opens (phone) — same 8 sections, full width`.

**Main column** (max 860px; grid `1fr 250px`, narrow `1fr`):
- `h1` `authTitle`: if section is `Goals` → `Goal 1 of 3 — Reading fluency`; **otherwise** → `Present levels of performance` (prototype simplification: all non-Goals steps show the PL editor).
- Chips: `Saved 12s ago` (green pill) · `School year 2026–27 (from district calendar)` (11.5px/600 `#64748B`).

**Goal editor** (`authIsGoal` = authStep===2):
- Card 1: label `Goal statement *` (asterisk `#B91C1C`); contentEditable field (border `1.5px solid #CBD5E1`, radius 10, 13px/600, lh 1.6) containing verbatim: `By March 2027, given a 4th-grade passage, Jordan will read aloud at 105 words correct per minute with 96% accuracy on 4 of 5 weekly probes.` (`aria-label="Goal statement — editable"`). Quality badges: `✓ Measurable` (green pill), `✓ Timebound` (green pill), `⚠ Baseline not referenced — add “from 62 wcpm”` (amber pill).
- Card 2, two fields side by side:
  - `Measurement method *` → filled select mock `Curriculum-based probe ▾` (border `#CBD5E1`).
  - `Frequency *` → empty select mock `Select… ▾` in **error state** (border `1.5px solid #B91C1C`, placeholder color `#94A3B8`) with error text `Required — how often will progress be measured?` (11px/700 `#B91C1C`).

**Present-levels editor** (`authIsPL` = authStep!==2):
- Label `Present level — reading *`; contentEditable (min-height 88px, `aria-label="Present level — editable"`) verbatim: `Jordan decodes grade-level text accurately but reads at 62 wcpm (fall benchmark: 25th percentile). Comprehension is age-appropriate when passages are read aloud. Jordan self-advocates for extra time…`
- Buttons: `✦ Draft from evidence (you review)` (purple-tint pill) → toast `Agent drafts from the 3 evidence items → lands as reviewable suggestion, never auto-saved`; `Plain-language check` (white pill) → toast `Plain-language rendering shown — what the family will read`.

**Sticky footer** (sticky bottom, `background:rgba(250,250,252,0.9); backdrop-filter:blur(4px)`): `Save & continue` (purple 44px) → toast `Saved. Validation: frequency still required on Goal 1`; `Save & resume later` (white outline) → toast `Draft saved — resumes from this exact field`.

**Right evidence rail** (soft card; hidden into single column on narrow):
- Overline `Evidence for this field`.
- Evidence buttons (white, radius 10, title 12px/800 + meta 11px/600 `#94A3B8`):
  1. `Fall benchmark — 62 wcpm (25th pct)` / `i-Ready · Sep 2026 · synced 2h ago` → toast `Benchmark report opens beside the field`.
  2. `12 weekly probes — rising trend` / `CBM · latest 2 days ago` → toast `Probe series opens`.
  3. `Teacher observation — loses place on long lines` / `D. Chen · Aug 12` → toast `Observation opens`.
- Footer: `Fields cite their evidence — reviewers see the same sources.`

---

## 7. Decide & activate screens

### 7.1 Meeting workspace (`meeting`, `/staff/iep/jordan-m/meetings/m_12`, screen 15)
Max 980px. Header: `h1` `Annual review planning — Thu Sep 3, 3:30 PM` · `Room 112 + video · interpreter requested (Spanish)` · right button `Reschedule` → toast `Reschedule flow: proposes 3 slots, family confirms`.

Two-column grid (1-col narrow). Left column:
- **Participants** card. Rows (avatar + `{name} · {role}` + tag):
  - `RA` `R. Alvarez` · `Case manager (facilitator)` — `Confirmed` (green; avatar #EDE9FE/#5B21B6)
  - `TM` `T. Mills` · `Parent` — `Confirmed · interpreter` (green; avatar #FFFBEB/#92400E)
  - `DC` `D. Chen` · `Gr 4 teacher` — `Confirmed` (green; avatar #ECFEFF/#0E7490)
  - `SK` `S. Kim` · `OT` — `No response` (amber; avatar #FEF2F2/#B91C1C)
  - `MR` `M. Ruiz` · `District rep` — `Declined — sub needed` (red; avatar #F1F5F9/#475569)
  - Button `＋ Add participant` (dashed border `1.5px dashed #CBD5E1`) → toast `Add participant: role picker + access scope`.
- **Agenda** card. Numbered rows (20px `#EDE9FE`/`#5B21B6` number chips, minutes right in `#94A3B8`):
  1. `Welcome + purpose (plain language)` — `5 min`
  2. `Progress on current goals — evidence walk-through` — `15 min`
  3. `Proposed v3 changes: +1 reading session, new self-regulation goal` — `15 min`
  4. `Parent questions + decisions` — `15 min`
  5. `Next steps: consent, signatures, effective date` — `5 min`
  - Footer: `Parent questions folded in: “How is reading going at school?” · “What happens if we disagree?”`

Right column:
- **Evidence packet** card — header + amber chip `80% assembled`. Body (12.5px/600, lh 1.7): `✓ Reading probes (12 weeks) · ✓ i-Ready fall report · ✓ OT service notes · ⚠ PT observation — **missing** · ✓ Work samples (3)`. Button `Open packet preview` (purple-tint) → toast `Packet preview: what each attendee will see (family view included)`.
- **Decision log & follow-ups** card — body: `Decisions record who decided, what, and when — during the meeting. Follow-ups become owned tasks with due dates.`; dashed empty-state box: `No decisions yet — the log opens when the meeting starts.`; row with amber dot: `Consent & signature readiness: consent request goes out only after the team review completes.`

### 7.2 Consent (`consent`, `/staff/iep/jordan-m/consent`, screen 17)
Max 720px. `h1` `Consent — staff view`. Single card:
- Stage pills (`CST`, current index 2): `Plan ready for review` (done, green), `Approval pending` (done, green), `Parent consent pending` (**current**: `#EDE9FE`/`#5B21B6`/`1.5px solid #C4B5FD`), `Signatures pending`, `Approved`, `Active` (future: `#F8FAFC`/`#94A3B8`/`#E2E8F0`). Pill style 11px/800, padding 4px 11px.
- Body: `Consent covers **initial provision of services in version 3**. The parent sees what consent means, how to decline, how to ask questions, and how it can be withdrawn later. Staff cannot consent on the family's behalf.`
- Status soft box: `Status: awaiting T. Mills · requested Aug 22 · reminder scheduled Aug 29 (you can cancel it)`.
- Buttons: `Adjust reminder` → toast `Reminder moved to Aug 30 evening — family preference`; `Answer a parent question` → toast `Parent question thread opens — answers post to the family portal`.
- Red footer (11.5px/700 `#B91C1C`): `The IEP cannot activate without recorded consent. There is no staff override.`

### 7.3 Signatures (`signature`, `/staff/iep/jordan-m/signatures`, screen 18)
Max 720px. `h1` `Signatures — version 3 (exact)`. Sub: `Each signer sees and signs only their own line. You are signed in as **R. Alvarez — Case Manager**.`
Rows (card; own line highlighted `1.5px solid #C4B5FD`, others `#E2E8F0`):
1. `T. Mills` / `Parent/guardian` — tag `Their line — not visible to you as signable` (neutral).
2. `R. Alvarez (you)` / `Case manager` — **stateful**: unsigned → tag `Your line` (purple pill) + purple CTA `Sign my line` (44px); after click sets `signed:true`, toast `Signed as R. Alvarez, Case Manager — version 3, timestamped. Only your own line.`, tag becomes `Signed Aug 25, 9:58 AM` (green) and the CTA disappears (card border returns to normal since `mine=false`).
3. `D. Chen` / `General education teacher` — `Pending` (amber).
4. `M. Ruiz` / `District representative` — `Pending` (amber).
Footer: `Signing affirms participation in the version 3 team decision. Consent is a separate step and is recorded separately.`

### 7.4 Activation readiness (`activate`, `/staff/iep/jordan-m/activate`, screen 19)
Max 720px. `h1` `Activation readiness — version 3`. Gate rows (card, dot + text 12.5px/700 + tag):
1. dot `#EF4444` — `Team review complete (all comments in)` — `Blocked` (red).
2. dot `#F59E0B` — `Parent consent recorded` — `Pending` (amber).
3. dot `#F59E0B` — `All required signatures collected` — `1 of 4` (amber).
4. dot `#F59E0B` — `PWN delivered for proposed changes` — `Draft only` (amber).
5. dot `#10B981` — `No version conflicts (v3 is latest)` — `Clear ✓` (green).
Amber soft box: `Activation is human-triggered after every gate is green. AIVO never auto-activates a plan.`
Button `Activate version 3 (sets effective date)` — **always disabled** in prototype (`actDisabled:true`; style `min-height:48px; background:#CBD5E1; color:#64748B; cursor:not-allowed`); clicking → toast `Blocked: gates above must all be green — no override exists`.

### 7.5 Version compare (`compare`, `/staff/iep/jordan-m/versions/compare`, screen 22)
Max 1020px. Header: `h1` `Compare — v2 (active) → v3 (draft)` · `3 changed sections · 1 added goal · nothing removed`.
Row cards: gray header strip (section name, 12px/800 on `#F8FAFC`), then two columns (`1fr 1fr`, narrow `1fr`): left `V2 — ACTIVE` (10.5px/800 `#94A3B8`; body `#64748B`), right `V3 — DRAFT` (10.5px/800 `#047857`; bg `#F5FBF7`; body `#0F172A`):
1. `Services — reading intervention`: old `3× 30 min weekly, small group (6:1)` → new `4× 30 min weekly, small group (6:1) — added session targets fluency, rationale linked to probe trend`.
2. `Goals — self-regulation (added)`: old `— (no goal in v2)` → new `Uses break card before escalation in 4/5 observed opportunities; baseline to be measured by Sep 8`.
3. `Accommodations`: old `5 accommodations` → new `6 — adds noise-reducing headphones (trialed successfully in Aug)`.

### 7.6 Permission denied (`perm`, `/staff/iep/casey-r`, screen 25)
Centered card (max 440px, radius 16, padding 28px 26px, centered text): 🔐 (36px) · `h1` `You don't have access to this case` (17px/800) · body: `Jordan Mills is outside your assigned caseload. IEP records are restricted to the learner's team under FERPA. If you believe you should have access, request it — the case manager approves.` · buttons `Request access` (purple 44px) → toast `Access request sent to R. Alvarez with your reason — decision is logged`; `Back to my caseload` (white outline) → `{screen:"cm", role:"cm"}` · footer `This access attempt was logged.` (11px/600 `#94A3B8`).

---

## 8. Responsive behavior (per device width)

Breakpoint flags: `narrow = width < 700` (**Phone 390 only**); `wide = width >= 1100` (**Web 1440, Tab landscape**); Tab portrait (834) is mid: not narrow, not wide.

| Aspect | Web 1440 / Tab landscape | Tab portrait 834 | Phone 390 |
|---|---|---|---|
| Browser chrome bar (`aivo.app{route}`) | Web 1440 only | no | no |
| Frame radius | 14px | 14px | 34px |
| `--pad` | 22px | 22px | 14px |
| `twoCol` grids (overview pairs, meeting, chooser, compare) | `1fr 1fr` | `1fr 1fr` | `1fr` |
| Home KPI grid | `repeat(4,1fr)` | `repeat(4,1fr)` | `1fr 1fr` |
| Goal stat grid `gCols` | `repeat(6,1fr)` | `repeat(6,1fr)` | `1fr 1fr` |
| Import grid `impCols` | `300px 1fr` | `300px 1fr` | `1fr` |
| Author grid `authCols` | `1fr 250px` | `1fr 250px` | `1fr` |
| Author section nav | 212px left nav | 212px left nav | hidden; `Step n of 8 · {name}` pill + `All sections` button |
| Case tab labels | full (`Progress & Evidence`…) | full | first word only (`Progress`, `Team`, `History`) |
| IEP Agent panel | 300px right column | **bottom sheet** (max-height 78%, top radius 20) | bottom sheet |
| Everything else | identical structure/copy; rows use `flex-wrap:wrap` to reflow | | |

Device frame scales down uniformly (`transform:scale`) when the canvas is narrower than the device width.

---

## 9. Support profiles / age bands / locales

**Not present in this prototype.** W4 has no Standard/Supported/Low Verbal/Non-Verbal/Pre-Symbolic profile switcher, no age-band or register switcher, and no locale switcher — all copy is single-register adult professional English. The only "modes" beyond screens are: role (5 personas, §3.2), device (4), data/recovery state (8), and the 2 accessibility QA toggles. The only i18n/accessibility-adjacent content facts: Spanish interpreter is requested for the meeting (`interpreter requested (Spanish)`, participant tag `Confirmed · interpreter`), and the consent/plain-language framing ("Plain-language check", "what the family will read").

---

## 10. Behavioral/product rules encoded (for implementers)

1. **AI boundaries**: Agent "Drafts & suggests · never signs, consents, or activates"; agent output lands as "Agent draft, unreviewed"; recommendations go to team review ("the team decides, not the Agent"); PWN drafting is agent-assisted but "humans review and send"; import extraction never becomes a draft without human review.
2. **Consent ≠ signatures**: separate legal steps, tracked separately; each signer sees/signs only their own line; no staff consent override; the plan "cannot activate without recorded consent".
3. **Activation gating**: 5 gates (team review, consent, signatures, PWN delivery, no version conflicts) must all be green; activation is human-triggered; disabled button + toast `Blocked: gates above must all be green — no override exists`; "AIVO never auto-activates a plan."
4. **Honest data**: unavailable feeds show "Unavailable" with last-good timestamp, never zero; stale goal data (>14 days) shows "Awaiting evidence", not 0%; unmeasured baselines show "Not yet measured"; data-sufficiency labels (`strong`/`thin`/`0 points`).
5. **Auditability**: `Audit history: 74 events · every read and edit of this case is logged`; every import accept/edit/reject audit-logged; denied access attempts logged; access requests and decisions logged.
6. **Recovery states** (§3.4): offline queues edits; conflicts preserve your text with a per-field merge view; stale drafts rebase onto the current version; expired sessions keep unsaved work locally; read-only active versions require an amendment.
7. **Ownership**: every queue item and next action has exactly one owner and a due date; follow-ups become owned tasks; bulk reassignment shows staff workload first ("no silent overloading").
8. **Blocking vs recommended**: readiness and status-details distinguish blocking gates (stop team review/consent) from recommended strengtheners.
9. **FERPA scoping**: cases outside the caseload hard-deny with request-access flow (`/staff/iep/casey-r`).

---

## 11. Complete toast copy index (all `say()` strings)

Home/KPI: `Filters the queue below` · `Quick service note: minutes, goal link, observation — 45 seconds` · `Session started — timer optional, minutes logged on save` · `Assignment sheet: staff caseload counts shown before you pick` · `Opens site-lead contact + sync diagnostics` · `Upstream status: provider-minutes feed — incident open` · `Assignment sheet for {N} queue(s): staff workload shown before you confirm` · `Reminders drafted for {N} queue(s) — you review before send` · `Select at least one row first`.
Banner: `Retrying the progress feed…` · `Merge view: your text vs S. Kim's — pick per field` · `Draft rebased onto version 3 — re-check goals` · `Sign-in sheet opens; local work restores after` · `Amendment flow opens — scoped changes only` · `OK`.
Case: `Reminders sent with the exact sections awaiting comment` · `Escalation note drafts to M. Ruiz (SPED lead) — you review before send` · `Reminder queued for tomorrow 8 AM — family prefers mornings` · `Placement rationale + LRE statement open` · `Quarterly report builder: pulls only goals with sufficient fresh data; thin goals flagged` · `Gentle reminder sent to D. Chen and S. Kim` · `Response drafts to family portal — human sends it` · `PWN drafting opens — Agent can draft, humans review and send`.
Goals: `Observation sheet: 60-second entry, auto-linked to Goal 1` · `Evidence drawer: 12 probes, 2 observations, i-Ready fall` · `Request sent to D. Chen: one more probe before Sep 5 report` · `Observation sheet opens for Goal 2` · `Evidence drawer: 3 rubric scores, request log` · `Reminder sent to D. Chen (2nd request)` · `First observation scheduled with behavior specialist` · `Evidence drawer is empty — shows the request trail` · `Request created: baseline observation, owner R. Alvarez, due Sep 8`.
Agent: `Agent runs: {label} (cites version + freshness, or reports unavailable)` · `Probe series opens at the cited rows` · `Benchmark opens` · `Accommodation log opens` · `Saved as draft note on Goal 1 (v3) — visible as “Agent draft, unreviewed”` · `Task created: schedule 1 extra probe in week of Sep 1 · owner D. Chen` · `Recommendation submitted for team review — the team decides, not the Agent`.
Import: `Source viewer jumps to page {N}` · `{cat} accepted → categorized into the draft (audit logged)` · `Inline editor opens with the source region beside it` · `{cat} rejected — kept in the audit trail, not in the draft` · `9 low-risk items accepted — each individually logged in the audit trail`.
Readiness: `Task created: baseline observation, due Sep 8` · `Reminders sent` · `Request sent to D. Chen`.
Author: `Section sheet opens (phone) — same 8 sections, full width` · `Benchmark report opens beside the field` · `Probe series opens` · `Observation opens` · `Agent drafts from the 3 evidence items → lands as reviewable suggestion, never auto-saved` · `Plain-language rendering shown — what the family will read` · `Saved. Validation: frequency still required on Goal 1` · `Draft saved — resumes from this exact field`.
Meeting: `Reschedule flow: proposes 3 slots, family confirms` · `Add participant: role picker + access scope` · `Packet preview: what each attendee will see (family view included)`.
Consent: `Reminder moved to Aug 30 evening — family preference` · `Parent question thread opens — answers post to the family portal`.
Signature: `Signed as R. Alvarez, Case Manager — version 3, timestamped. Only your own line.`
Activate: `Blocked: gates above must all be green — no override exists`.
Perm: `Access request sent to R. Alvarez with your reason — decision is logged`.

---

## 12. Screen/state combo count

22 rail-reachable screen states: 5 role homes + 6 case-workspace states (5 tabs + agent-open) + 5 create/author states (chooser, import, readiness, author step "Present levels", author step "Goal authoring") + 6 decide/activate states (meeting, consent, signature, activate, compare, perm). Orthogonal modifiers multiply these: × 4 devices × 8 data states × high-contrast × hit-targets, plus local toggles (`stTech`, `bulk`+`sel`, `signed`).
