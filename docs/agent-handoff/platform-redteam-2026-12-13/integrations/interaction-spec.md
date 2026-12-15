# Interaction specification: district integrations (D20, Phase A)

**Owner:** Antigravity  
**Scope:** Interaction behaviour, state transitions, error handling, focus, keyboard, screen reader, and web/mobile parity for Clever, Google Classroom, and Canvas integrations. No product code in Phase A; implements after the owner's Gate decision alongside Codex's samples and Devin's Gate B proposals.  
**References:** `integrations/BRIEF.md`, `evidence/integrations.md` (IN-1 to IN-20), `classroom-sync/BRIEF.md` (D16), `DECISIONS.md` (D11, D13, D15, D16, D20).

---

## 1. Shared accessibility & state rules (every journey)

- **Hit targets:** minimum `44 × 44 px` for all adult controls (district admin, school admin, teacher, parent); minimum `64 × 64 px` for all learner controls (D11/D13).
- **Focus management:**
  - Opening any dialog moves focus to the dialog heading or first interactive field; closing via Cancel or `Escape` restores focus to the triggering control.
  - Returning from an OAuth redirect (`?connected=`, `?error=`, `?connection=`) cleans the query parameters via `history.replaceState`, moves focus to the returned provider's status banner/card, and announces the outcome via a live region.
  - Destructive confirmation (Disconnect / Delete imported data) moves focus to the provider row's status region once settled.
- **Live regions:**
  - In-flight progress (`Connecting…`, `Testing connection…`, `Sync running…`) uses `role="status"` + `aria-live="polite"`.
  - Actionable errors (`Sync failed`, `Needs re-authorization`, denied consent, bad redirect URI, role refusal) use `role="alert"` and keep the triggering control reachable so keyboard users can recover without hunting the page.
- **Honest states:** a failed read never renders as empty or zero; `"Connected"` on an instructional provider requires a live grant **and** at least one confirmed course mapping (otherwise `"Connected — finish setup"` or `"Authorized — continue setup"`).
- **Language & RTL:** every user-visible string lives in the 10-locale catalogues (`en`, `ar`, `de`, `es`, `fr`, `hi`, `ja`, `ko`, `pt`, `zh`); Arabic (`dir="rtl"`) mirrors layout, icons with direction, and step order while keeping exact URLs, client IDs, and technical codes LTR (`dir="ltr"`).
- **Provider branding:** Clever, Google Classroom, and Canvas buttons and marks use each provider's official asset files under brand rules, never redrawn.

---

## 2. District admin connect journey (`/admin/district/integrations`)

### 2.1 Role visibility & authorization boundary (IN-6)

- **District admin (`district_admin`):** full Connect, Test connection, Sync, Reconnect, Policy, and Disconnect controls.
- **School admin (`school_admin`):** read-only connection status and last sync health plus a plain notice naming the district admin as the role that connects or disconnects providers. Connect / Reconnect / Disconnect controls are not rendered (resolving the IN-6 web/backend mismatch).
- **Teacher (`teacher`):** sees only whether their class is connected and whom to ask (D16 choice 5 / D20 choice 2).

### 2.2 Step order by provider

#### A. Clever (roster + sign-in; no coursework source)
1. **Pre-check:** row displays one of seven states (`Not configured`, `Not connected`, `Connecting…`, `Connected`, `Sync running`, `Sync failed`, `Needs re-authorization`).
2. **District authorization basis:** before the first Connect on a tenant without a recorded district authorization basis (`coppa.md:225`), an inline confirmation step records the district's FERPA/COPPA authorization basis (or blocks Connect until recorded).
3. **Start OAuth:** clicking **Connect** sends `POST /api/integrations/clever/connect` → row enters `Connecting…` (`disabled` button + polite live status `"Connecting to Clever…"`).
4. **While provider page is open:** browser navigates to Clever's OAuth consent screen (`authorizationUrl` with opaque server-verified `state`). If the admin returns via Back without completing OAuth, the page re-reads `GET /api/integrations` and cleanly resets to `Not connected` (never stuck in `Connecting…`).
5. **Callback return:** `GET /api/integrations/oauth/callback` validates `state`, stores encrypted tokens (Proposal 7 key ID), reconciles the connection, and redirects to `/admin/district/integrations?connected=clever`. Page strips `?connected`, announces `"Clever connected"`, and focuses the Clever row with **Test connection**, **Sync**, **Reconnect**, and **Disconnect** controls.

#### B. Google Classroom (courses, classwork, materials, optional submissions)
1. **Pre-check & scope disclosure:** card shows what data flows (courses, topics, published classwork, materials; submission status only if granted; no unused `announcements.readonly` scope; grade write-back disclosed honestly per D20 choice 8) and notes the single-admin grant limit for the pilot (D20 choice 9).
2. **District authorization basis:** same check as Clever before first connect.
3. **Start OAuth:** clicking **Connect** enters `Connecting…` and navigates to Google's OAuth consent URL.
4. **Callback return:** redirects to `/admin/district/integrations?connected=<id>` in `Authorized — continue setup` (live grant, 0 mapped courses) until at least one course mapping is confirmed under the **Courses** tab (`discover → map → confirm`), at which point status promotes to `Connected`.

#### C. Canvas (Instructure LMS — per-district instance URL + Developer Key)
1. **Open dialog:** clicking **Connect** opens `CanvasConnectDialog` with focus on the auth-mode fieldset (`OAuth2 Developer Key` recommended; `Admin API token` fallback).
2. **Show exact redirect URI (IN-6):** inside the OAuth2 section, display the exact callback URI the district must enter on its Canvas Developer Key in a read-only `dir="ltr"` monospace box with a **Copy redirect URI** button (`44 px` target, polite live confirmation `"Copied redirect URI"`):
   - Production: `https://api.aivolearning.com/api/integrations/oauth/callback`
   - Staging: staging API callback URL from server config (never a placeholder like `your-aivo-domain`).
3. **Validate & submit:** validates HTTPS origin (no credentials in URL), non-empty Developer Key client ID, secret length ≥ 8. Submitting sets `data-state="pending"`, disables Cancel/Submit, and posts to `POST /api/integrations/canvas_lms/connect`.
4. **OAuth handover:** for OAuth2 mode, navigates to the district's Canvas authorize page (`authorizationUrl`); on callback, lands in `Authorized — continue setup` with the **Courses** tab ready. Secrets are never rendered back after submission.

### 2.3 Error states & recovery

| Error condition | What the admin sees | Control state & recovery |
| --- | --- | --- |
| **Provider not configured** (missing platform credentials in Vault) | `Not configured` badge + status explanation: credentials are not configured for this environment; contact Aivo support. Never displays env var or Vault secret names. | Connect button disabled with `aria-describedby` pointing to the reason. |
| **Denied consent at provider** (`?error=access_denied`) | Alert banner on `/admin/district/integrations`: `"Consent was cancelled at {Provider}. Nothing was changed."` | Provider stays `Not connected` (or keeps prior healthy state on failed Reconnect); focus moves to the provider's Connect / Reconnect button. |
| **Canvas Developer Key wrong redirect URI** | Alert inside `CanvasConnectDialog` or callback error banner showing the exact required URI (`https://api.aivolearning.com/api/integrations/oauth/callback`) with a **Copy redirect URI** button and checklist ("Check Redirect URI in Canvas Developer Keys, then retry"). | Dialog preserves the entered Canvas URL and Client ID (clears secret) so the admin does not retype everything. |
| **Expired / revoked grant** (`needs_reauth` / `invalid_grant` / HTTP 401) | `Needs re-authorization` amber badge + alert explaining the grant lapsed and a sync retry alone cannot fix it. | **Reconnect** is the primary button; **Sync** is withheld until re-authorized. |
| **Sync failed** (e.g., HTTP 429, upstream 502, watchdog error) | `Sync failed` error badge + exact human-readable reason in `role="alert"`. | Both **Sync** (full-sync retry — N8) and **Reconnect** remain available as distinct controls. |
| **OAuth state mismatch / expired state** | Alert: `"That sign-in session expired before returning to Aivo. Start Connect again."` | Clean state, focus on Connect button. |

### 2.4 Test connection, Sync, and Disconnect

- **Test connection:** read-only button on connected/authorized rows (`POST` or `GET` connection health/probe). Announces `"Testing {Provider} connection…"` (`aria-live="polite"`), then renders an inline result listing live reachability, verified scopes/capabilities, and timestamp without mutating roster or classwork data.
- **Sync:** triggers a full sync via the durable queue (distinct from Reconnect). Enters `Sync running` (`aria-live="polite"`, button disabled with `"Syncing…"`). While running, Reconnect stays distinct and disabled only while the POST request itself is in flight.
- **Disconnect (with confirmation):**
  1. Clicking **Disconnect** opens `DestructiveDialog` (focus trapped; Escape closes and returns focus to Disconnect).
  2. Dialog states clearly:
     - which provider and district connection will be disconnected;
     - that Aivo will **revoke provider tokens** (Google / Canvas) or clear the grant (Clever);
     - what happens to imported roster and coursework rows on the counsel-approved deletion schedule (Proposal 6), and that existing learner mastery history is preserved;
     - requires typing the provider name (or explicit confirmation phrase) to arm **Disconnect {Provider}**.
  3. On confirm, button enters `"Disconnecting…"`, completes revocation + queued deletion, shows a receipt notice (`role="status"`), and moves focus to the provider row (now `Not connected`).

---

## 3. Teacher review of imported work (syllabus review)

### 3.1 Single pipeline (D16 + D20 rule)

Imported Google Classroom and Canvas work enters the **same** teacher syllabus review workspace (`/teacher/curriculum` and `/teacher/classroom-sync`, plus mobile `TeacherWeekly.tsx` parity) as uploaded syllabi — never a separate steering pipeline.

- **Co-teachers:** co-teachers on a mapped classroom receive the same overview and review controls as the primary teacher (fixing IN-15's 404).
- **Source chip:** every imported item carries an explicit provenance chip — `From Google Classroom` or `From Canvas` (with provider icon, `aria-hidden="true"`, and full text name) — visually distinct from `Uploaded syllabus` and `Aivo`.
- **Teacher decides (D20 choice 3):** imported items never steer lessons until a named adult confirms the objective match (unless the owner selects automatic steering at the gate, in which case auto-matched items still carry `Auto-matched` provenance and a one-step Correct/Ignore path).

### 3.2 Item actions

Each review card exposes four explicit controls (`min-h-[44px]`):
1. **Confirm match** — accepts the suggested objective(s) and records the confirming teacher's user ID + timestamp. Immediately eligible for the learner's next lesson planner cycle.
2. **Correct objective** — opens an inline/drawer objective picker scoped to the class's subject and published/draft curriculum so the teacher selects the **exact objective** (not unit-only, fixing IN-15's stale machine-picked objective bug). Choosing an objective replaces the machine-picked objective list and saves as teacher-confirmed.
3. **Ignore** — marks the item ignored so it never steers lessons and leaves the active review queue (reversible from the `Ignored` filter; source item in Google Classroom / Canvas is untouched).
4. **Mark supplemental** — keeps the item visible in the learner's Work feed as optional practice without overriding the class's primary weekly objective.

### 3.3 Unmatched work (`UNRESOLVED`)

When an imported item matches no curriculum objective:
- It displays a calm `"Needs a look"` (`⚠`) badge with plain guidance ("Aivo couldn't match this assignment to a class objective yet").
- It **never** silently guesses an unrelated objective and **never** blocks the learner's existing lesson plan.
- The teacher can either **Pick an objective** (promoting it to confirmed steering), **Keep as extra practice** (supplemental), or **Ignore**.
- Draft selections made while browsing multiple items stay preserved in local state until confirmed or discarded (warning before navigating away with unsaved edits).

### 3.4 Keyboard & screen reader order

1. Skip link → Page heading (`<h1>`) → Course context & sync status landmark (`<section aria-label="Course sync status">`).
2. Filter tabs (`Needs review`, `Confirmed`, `Supplemental`, `Ignored`, `Removed at source`) using standard `role="tablist"` with Left/Right arrow navigation and `Home`/`End`.
3. Item list (`<ul>`): each item shows title → source chip (`From Google Classroom` / `From Canvas`) → optional due date (only if set by teacher) → match status chip → **Review** / inline controls.
4. Action group order inside an item: **Confirm match** → **Correct objective** → **Supplemental** → **Ignore**.
5. After confirming or ignoring an item, focus advances deterministically to the next item's heading in the list (or to the `"All caught up"` status heading when the last item clears), and a polite live region announces `"{Item title} confirmed for {Objective}"` or `"{Item title} ignored"`.

---

## 4. Learner cue: "for your class work" (web & mobile)

### 4.1 Where it shows

1. **Lesson welcome screen** (`lesson-root-welcome`) and **Why this lesson? chip/panel** (`WhyLessonChip` / `WhyLessonPanel` on web; `TutorStage` chip/sheet on mobile).
2. **My Work feed** (`WorkFeedClient.tsx` on web; `LearnerMyWork.tsx` on mobile): provenance chip (`Google Classroom` / `Canvas`) + optional calm link `"Check in {Provider}"` when submission read scope is not granted.

### 4.2 Copy by D13 functioning level & grade register

Honesty rule (D16 CS-2): never say `"this week"` unless the objective was selected by a real dated class calendar; never say `"for your class"` unless a confirmed class item or plan actually drove the lesson.

| D13 register / presentation | Welcome / chip cue | Expanded "Why this lesson?" text | Visual / access rules |
| --- | --- | --- | --- |
| **`prek2` / early reader / non-reader** | Icon + short chip: `"For your class"` (with read-aloud tap target) | `"Your teacher shared this for class. Let's practice together."` | `64 × 64 px` read-aloud button; familiar school/book icon; no provider jargon required in the chip. |
| **`g35` (grades 3–5)** | `"From your class: {Topic}"` | `"This practice goes with your class work from {Provider}: {Assignment title}."` | Calm neutral card; provider icon + name; no points/grade urgency. |
| **`g68` (grades 6–8)** | `"From {Provider}: {Topic}"` | `"Your teacher confirmed this topic from {Provider} ({Assignment title}) so your practice matches class."` | Clear source attribution; optional link to view item in My Work. |
| **`g912` (grades 9–12)** | `"Class alignment · {Provider}"` | `"Aligned to {Assignment title} from {Provider}. Confirmed by {Teacher}."` | Concise, respectful adult-adjacent tone; no infantilizing copy. |
| **`cvi` / `aac` / reduced-sensory** | High-contrast single-line pill: `"Class topic"` (no decorative sparkles) | Short single sentence read aloud on demand; switch-scan reachable. | Respects reduced motion, high-contrast palette, and `64 px` floor. |

### 4.3 Pressure & deadline rule

- **Never invent a deadline:** if the teacher's assignment in Google Classroom or Canvas has no due date, **no due chip renders anywhere** (neither in the lesson cue nor in My Work).
- **When a real due date exists:** show it calmly on the Work row only (`"Due Thu, Dec 17"` in neutral/warm tone; past due renders in calm neutral slate, never red, never `"OVERDUE!"`, never a countdown timer, and never repeated inside the lesson activity itself).

---

## 5. Clever sign-in (web & mobile; students & teachers)

All Clever sign-in paths use **server-verified OAuth** (D20 Proposal 1). No client ever posts a bare email or external ID to mint a session (IN-1 stays permanently closed).

### 5.1 Students (web `/signin` & mobile `Login.tsx`)

- **Entry control:** official `"Sign in with Clever"` button (`min-h-[64px]` on learner sign-in view) alongside the existing Aivo **Classroom QR Badge** button (`Scan my badge`) and PIN pad.
- **Youngest / non-reading students:**
  - Button pairs the official Clever mark with clear short text (`"Clever"`) and an optional speaker/read-aloud icon (`"Sign in with Clever"`).
  - For pre-readers using Clever Badges, selecting **Scan my badge** opens the camera/QR reader (supporting Aivo classroom badges today and Clever Badge redirect flow once Proposal 1 ships) so a child never has to type an email or district name.
  - On mobile, tapping **Sign in with Clever** opens the system auth browser (`ASWebAuthenticationSession` on iOS, Chrome Custom Tab on Android via `expo-web-browser`), returns via `aivo://auth/clever/callback` with PKCE + opaque `state`, and exchanges the code server-side.
- **Unrostered or cancelled sign-in (child-safe recovery):**
  - **No JIT learner creation:** if the verified Clever student ID is not matched to a rostered Aivo learner, the screen shows a calm, non-blaming message (`"We couldn't find your class account yet. Ask your teacher for help."`) with a single `64 px` **Go back** button — never raw HTTP codes, never a blank screen.
  - **Cancelled browser sheet:** returns focus to the `"Sign in with Clever"` button with a gentle status `"Sign-in cancelled. Tap Clever when you're ready to try again."`

### 5.2 Teachers (web `/signin` & mobile `Login.tsx`)

- **Entry control:** official `"Sign in with Clever"` button (`min-h-[44px]`) in the adult school-sign-in group alongside SAML/OIDC and email/password.
- **Flow:** navigates to `GET /api/auth/clever/start?audience=teacher` (PKCE + `state`), verifies Clever ID token / userinfo server-side, binds the Clever user ID to the existing rostered teacher account in the district tenant, sets the verified session cookie/token, and lands on `/teacher` (or mobile Teacher Home).
- **Failure states:**
  - Unrostered teacher: `"Your Clever account isn't linked to an Aivo school yet. Ask your district administrator to sync your roster."`
  - District Clever not configured / disabled: button hidden or refused with a clear district-admin contact notice.
  - Account with MFA requirement (if district policy requires step-up): transitions cleanly to the existing MFA challenge before minting the full session.

---

## 6. Family notice (web & mobile)

### 6.1 Where it appears (D16 choice 17 / D20 choice 7)

Whenever a learner's school or district has an active Clever, Google Classroom, or Canvas connection feeding roster or classwork data into Aivo:
1. **Parent Home (`/parent` & mobile Parent Home):** compact informational notice inside the `"This week in class"` / `"School connection"` card.
2. **Parent Plan (`/parent/plan` or School Plan section beside IEP, web & mobile):** persistent `"Connected school systems"` block listing each active school integration for that child.
3. **Caregiver view:** read-only mirror when the caregiver's grant includes curriculum.

This is a **transparency notice**, not a consent-gate change (the district records its FERPA/COPPA school-official authorization basis before connecting).

### 6.2 What it says

Each connected-system entry states four plain facts:
1. **Which system:** `"Connected by {District or School name} through {Google Classroom / Canvas / Clever}."`
2. **Since when:** `"Active since {localized date}."`
3. **What flows:**
   - For Clever: `"Shares your child's class roster so their teacher can set up Aivo."`
   - For Google Classroom / Canvas: `"Shares class topics and assignments so Aivo practice matches class. Aivo does not change grades on teacher-written work."` (If grade write-back for Aivo-created LTI assignments is enabled for the district, add: `"Scores for Aivo-created activities may be shared back to {Provider}."`)
4. **How to ask the school to stop:** `"Questions or want to pause school sync for your child? Contact {School/District admin contact or 'your child's teacher or school administrator'}."` (with a link to the existing Parent → Teacher message composer when messaging is available).

### 6.3 Accessibility & localization

- Rendered as a semantic `<section aria-labelledby="...">` (never an intrusive blocking modal).
- Localized in all 10 locales, mirrored cleanly in Arabic RTL, with `44 px` touch targets on any contact link.
