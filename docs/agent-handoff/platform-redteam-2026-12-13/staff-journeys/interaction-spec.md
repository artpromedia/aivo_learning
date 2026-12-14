# Staff Journeys Interaction Specification & Accessibility Plan (D18)

- **Owner:** Antigravity (behaviour, focus, keyboard, touch, assistive technology, automated verification)
- **Scope:** All ten missing staff-console interaction patterns in `apps/platform-admin` (and their shared primitives in `packages/admin-ui`) for the unified nine-role `PlatformShell` (`staff-journeys/one-console-plan.md`), plus the cross-surface customer-consent card touchpoint (Phase B).
- **Extends:** `admin-dashboards/interaction-spec.md` (D14 shell, KPI cards, charts, tables, count tiles, tabs, and base board).
- **Findings addressed:** `SD-1` to `SD-17`, `SJ-1`, `SJ-2`, `SJ-9`, `SJ-11`, `SJ-13`, `SJ-14`, `CS-4`, `CS-6`, `CS-8`, `CS-17`, `MK-4`, `MK-5`, `OPS-1`, `OPS-2`, `OPS-4`, `OPS-5`, `OPS-9`, `OPS-10`.
- **Status:** Phase A (specification and accessibility plan; **no product code changed**; Phase B implementation waits for the owner's Gate A/B approval).

---

## 0. Global Invariants (Inherited from D14 & Hardened for D18)

Every pattern in this document obeys all invariants in `admin-dashboards/interaction-spec.md` §0 plus the following D18 floors:

- **One console (Choice 1 & Choice 14 adopted 2026-12-14):** All ten patterns ship exclusively inside `PlatformShell` (`one-console-plan.md` §2) with **no red internal band** (following the approved D14 platform sample). No new pattern is built in `PlaneFrame` or `WorkforceConsole`.
- **Breakpoints & reflow:** `1440 px`, `1112 px`, `834 px`, `390 px`, `320 CSS px` (WCAG 1.4.10), and `200% zoom` (WCAG 1.4.4) with zero horizontal document overflow (`scrollWidth <= clientWidth + 1`).
- **Target size (`SD-7`):** Every interactive control (buttons, icon buttons, picker clear/remove chips, disclosure toggles, tab buttons, stage-move triggers, pagination controls, checkbox/radio hit boxes) has a minimum clickable/tappable area of **44 × 44 CSS px** (`min-h-11 min-w-11` where standalone). Adjacent controls keep at least `4 px` separation.
- **Typography (`SD-6`):** Body and form-input text ≥ `16 px` (`1rem`, preventing iOS Safari auto-zoom on focus); metadata, timestamps, and helper captions ≥ `14 px`.
- **Contrast (`SD-5`, `SD-8`):**
  - Body text ≥ `4.5:1`; headings/large text ≥ `3:1`.
  - Form field borders, checkboxes, radios, switches, and focusable boundaries ≥ `3:1` against adjacent surface (`#817D94` on `#FFFFFF` = `4.02:1`; never `#E4E0EC` at `1.3:1`).
  - Role chips use neutral surface + ink text (≥ `7:1`) and localized catalogue role names, never raw codes (`PLATFORM_MKT`) in low-contrast team hues (`2.15:1`–`4.47:1`).
  - Status badges pair icon + text + D1 status tokens (never colour alone; never raw Tailwind `red-*`/`amber-*`/`emerald-*`/`sky-*`/`rose-*` hues).
- **Focus indicator (`SD-15`):** `:focus-visible` uses a **3 px solid** `#1649AD` outline with **3 px offset** (`outline: 3px solid var(--focus-ring); outline-offset: 3px`, contrast `8.5:1` on `#FFFFFF`), with `scroll-margin-block-start: calc(var(--admin-header-height) + 16px)` so sticky headers never obscure focus (WCAG 2.4.11).
- **Tables (`SD-15`):** Every `<th>` carries explicit `scope="col"` or `scope="row"`, and every data table carries `<caption>` (visible or `sr-only`) or `aria-labelledby`.
- **Logical direction & Arabic RTL (`SD-15`):** All spacing, borders, alignment, and positioning use CSS logical properties (`ms-*`, `me-*`, `ps-*`, `pe-*`, `start-*`, `end-*`, `border-s`, `border-e`, `text-start`, `text-end`). Directional icons mirror in `:dir(rtl)`; non-directional icons (check, lock, bell, warning, clock, search) never mirror.
- **Localized time with zone (`T7`, `OPS-2`, `SD-10`):** Never print raw or sliced ISO strings. Every timestamp formats in the operator's locale and local timezone with explicit timezone abbreviation (e.g., `Dec 14, 2026, 2:35 PM PST`) inside `<time dateTime={iso}>`, with exact UTC ISO available via an expandable/copyable details disclosure for engineering/security investigations.
- **Reduced motion & forced colours:** All animations/transitions collapse to `0.01ms` under `prefers-reduced-motion: reduce`; all boundaries, selected pills, tabs, and badges carry explicit `1px`/`2px` borders and system-colour compatibility under `forced-colors: active`.
- **Honest states:** `loading`, `empty`, `partial`, `stale`, `unavailable`, `read_only`, and `denied` are distinct. A failed read never renders `0` or an empty table (`OPS-10`, `CS-11`).

---

## 1. Pattern 1 — Record Detail

Used for: **Lead record**, **Deal workspace**, **Support case**, **Tenant record**, **Pilot record**, **Privacy request**, **Content pack**, **Correction incident**, **Continuity transition**, **Tutor detail** (`SD-10`). Replaces the four divergent layouts (drawers vs full pages vs V2 Records vs workforce panels) with one canonical full-page structure (plus optional quick-preview side sheet only where a queue stays visible, never duplicating full edit forms in both).

### 1.1 Structure & Landmarks
1. **Breadcrumb & Back link** (`<nav aria-label="Breadcrumb">`): links back to the parent queue preserving its active filter/cursor query string (`?from=` / `?tab=` / `?q=`).
2. **Record Header** (`<header>`): `<h1>` record title + human-readable reference number (e.g., `CASE-1042`, `LEAD-883`, copyable ID button `≥ 44 px`), status pill, primary owner/assignee chip, primary actions (at most 1 primary + 2 secondary + overflow menu), and `Read-only` pill if `!mayManage`.
3. **Stale / Conflict Banner slot** (directly below header, `role="status"` or `role="alert"` when active).
4. **Two-region workspace** (`1440 / 1112 px`: 8-col primary work area + 4-col sticky Facts & Relationships sidebar; `≤ 834 px`: single column with collapsible **Record facts** disclosure above or tabbed alongside the primary stream).
5. **Primary Work Area:** `Tablist` (e.g., `Activity & notes`, `Linked records`, `Details & edits`, `Audit`) using D14 `Tabs` keyboard semantics (`ArrowLeft`/`ArrowRight` in visual direction, `Home`/`End`, automatic or manual activation).

### 1.2 Tab Order & Focus Transitions
- **Page load / deep link:** Focus lands on document top (`Skip to content` → Top bar → Sidebar → Main); `<main id="platform-main" tabIndex={-1}>` receives focus on skip-link activation.
- **Reading & Tab order inside `<main>`:** Breadcrumb/Back → Record header copy-ID & actions → Stale banner actions (when visible) → Facts sidebar quick actions (at `≤ 834 px` placed before tabs or inside `Details` tab so visual and DOM order match 100%) → Section tabs → Active tab panel (Composer → Timeline / Form → Load more).
- **Focus after every action:**
  - **Inline field edit saved** (e.g., priority, owner, status): focus stays on the trigger control (or returns to the field's "Edit" trigger if an inline editor closed); polite live region announces `"<Field> updated to <Value>"`.
  - **Modal action completed** (e.g., Resolve case, Reassign, Close lost, Approval): modal closes via `@aivo/overlay-kit`, `inert` releases, focus returns to the button that opened the modal (or to the Record Header `<h1>` with `tabIndex={-1}` if the triggering button was removed by the state transition, e.g., `"Resolve"` removed once status becomes `Resolved`); polite live region announces the outcome and new status.
  - **Destructive / terminal action** (e.g., Close, Cancel, Archive): focus moves to the status banner or Record Header `<h1>` (`tabIndex={-1}`), never left on an unmounted button (`document.body` focus drop is a bug).
  - **Failed mutation:** Focus stays inside the triggering form/modal on the error summary or first invalid field (`aria-invalid="true"`). User input is NEVER cleared.

### 1.3 Timeline Pagination ("Load more")
- Never use infinite scroll on a record timeline (breaks footer access and keyboard predictability).
- Render an explicit `<button type="button">` (`min-h-11`): `"Load older activity (<remaining> more)"` (or `"Load older activity"` when total is unknown).
- While fetching: button sets `aria-busy="true"` and disables duplicate clicks while remaining focusable (`aria-disabled="true"`).
- **Focus handoff on resolve:** Move focus to the **first newly appended timeline item** (`tabIndex={-1}`, with `scroll-margin-block-start` applied) and announce politely: `"Loaded <N> older entries"`. When no older entries remain, replace the button with non-interactive end-of-history text (`"Start of record history"`) and announce `"All activity loaded"`.
- On load failure: keep previously loaded items intact, render an inline `role="alert"` error beside the button with `"Retry"`, and keep focus on the Retry button.

### 1.4 Stale Record & Optimistic Concurrency Handling
- Every mutable record carries its server `version` / `updatedAt` token (matching `support_tickets` version guards).
- **Background staleness (poll / visibility return / SSE hint):** If the server version advances while the operator has the record open:
  - Non-blocking polite banner (`role="status"`): `"This record was updated by <Actor> at <local time>. Refresh to see the latest changes."` with a `≥ 44 px` `"Refresh record"` button. Never silently overwrite open composer drafts or form fields.
- **Write-time conflict (`HTTP 409 conflict`):**
  - Alert banner (`role="alert"`) moves focus to the conflict summary: `"Someone else updated this record while you were editing. Your changes were not saved."`
  - Preserve the operator's unsaved draft in-memory / `sessionStorage`, show what changed on the server (or provide `"Load latest & keep my draft"` + `"Discard my changes"` buttons, both `≥ 44 px`).

### 1.5 Responsive, RTL, Reduced Motion & Forced Colours
- `1440 / 1112 px`: 2-column split (primary + facts rail).
- `834 / 390 / 320 px` & `200% zoom`: single column; header actions wrap cleanly with `≥ 44 px` height; copy-ID and status pills wrap without truncation.
- RTL: breadcrumb chevrons mirror; facts rail sits at inline-end (left in Arabic).
- Forced colours: record header divider, tab indicator, and stale banner carry `2px solid CanvasText` / `Highlight` borders.

---

## 2. Pattern 2 — Activity Timeline (Embedded & Cross-Store Activity Log)

Used in: **Record Detail** (per-record history) and **`/platform/audit` Cross-Store Activity Log** (`OPS-1`, `OPS-2`, `BRIEF` §3.3).

### 2.1 Structure & Semantics
- Rendered as an ordered list `<ol aria-label="Activity timeline">` grouped under date headings (`<h3>` / `<h4>` per local calendar day).
- Each entry (`<li>`) exposes structured metadata in deterministic order:
  1. **Entry kind badge** (icon + label: `System event`, `Internal note`, `Customer reply`, `Call`, `Meeting`, `Outbound email`, `Approval`, `Security action`) — never colour alone.
  2. **Actor & Team (role):** Display name + neutral localized role chip (`SD-5`). Never `"unknown"` or empty actor (`BRIEF` §3.3).
  3. **Localized timestamp + timezone:** `<time dateTime={iso}>Dec 14, 2026, 2:35 PM PST</time>`.
  4. **Summary / body:** Plain-language sentence (`SD-13`), not raw `sales.quote.issued` codes. Raw action code, target ID, source store (`admin_audit_log`, `audit_events`, etc.), and receipt ID live inside a collapsible `"Technical details"` `<details>`/`<button aria-expanded>` disclosure for Engineering/Security/Super.
  5. **Outcome & Linked target:** Explicit outcome badge (`Succeeded`, `Refused`, `Failed`) and clickable link to the target record (when the viewer's role is authorized to open it).

### 2.2 Filtering (Cross-Store Activity Log — `OPS-2`, `T7`)
- Filter bar exposes: **Team (role)**, **Person (actor picker)**, **Action**, **Target / Record ID**, **Tenant (picker)**, **Outcome (`result`)**, and **Date range (`from` / `to` in local timezone, converted to ISO UTC on wire)**.
- Applying or clearing filters updates URL query parameters, announces `"Showing <N> activity entries"` (or `"No activity matches these filters"` with a `"Clear filters"` button) in a polite `role="status"` region, and **keeps focus on the Apply/Filter control** (never resets focus to top of page).
- Until Devin's unified cross-store read model lands (`T7`), the page header explicitly names which store is shown and which stores are not included yet, and never displays blank or fabricated success/failure counts.

---

## 3. Pattern 3 — Compose & Log (Sales Outreach & Staff Activity Logging)

Used in: **Lead record** and **Deal workspace** (`SJ-2`, `SJ-14`), and shared for internal notes across records.

### 3.1 Structure & Activity Kinds
- Segmented kind selector (`role="tablist"` or `role="radiogroup"`, each option `≥ 44 px` tall):
  - **Log note** (required: `body`).
  - **Log call** (required: `contact` picker, `outcome` select, `summary`; optional: `duration`, `nextStep`, `dueDate`).
  - **Log meeting** (required: `contact` picker, `occurredAt` date/time, `outcome`, `summary`; optional: `nextStep`, `dueDate`).
  - **Send email** (required: `recipient` contact from lead/deal, `subject`, `body`; optional: `nextStep`, `dueDate`; sends one email at a time via `comms-svc`, never bulk/sequences per `BRIEF` choice 11).
  - **Follow-up task** (required: `title`, `dueDate`, `assignee` picker; delivers reminder to `/platform/notifications`).
- **Opt-out / Suppression guard (`SJ-14`):** When a contact or lead has opted out of outreach or is on the suppression list, switching to **Send email** renders a prominent `role="status"` notice (`"This contact opted out of email outreach on <date>. Email sending is disabled."`) and disables the Send button (`aria-disabled="true"` with `aria-describedby` pointing to the notice). Logging an inbound call/note remains allowed.

### 3.2 Validation, Draft Keeping & Unsaved-Changes Guard
- **Required fields:** Marked visibly (`Required` or `*` with legend) and programmatically (`aria-required="true"`). Validation runs on blur (soft hint) and on submit (hard stop: inline errors linked via `aria-describedby` + `aria-invalid="true"`, focus moves to the first invalid field).
- **Draft persistence:** Every keystroke (debounced `300 ms`) saves the in-progress draft to `sessionStorage` keyed by `aivo.staff.draft.v1:${operatorId}:${recordType}:${recordId}:${kind}` (no learner PII; cleared immediately on successful submit, on explicit `"Discard draft"` confirmation, or on sign-out).
- Switching tabs inside the composer preserves the draft for each kind; returning to the page restores the draft with a subtle polite badge `"Draft restored"` and a `≥ 44 px` `"Discard draft"` button.
- Leaving the page with a dirty draft triggers a browser `beforeunload` warning (and in-app confirmation dialog when navigating via shell links if practical).

### 3.3 Send / Save Failure & Live Timeline Insertion
- **Idempotency:** Every submit carries a client-generated idempotency key per draft attempt (regenerated only after success or explicit edit) so clicking Retry after a network timeout never sends two emails or logs two duplicate calls.
- **On failure:** Submit button exits busy state, composer stays open with **100% of text and field values preserved**, an inline `role="alert"` explains the failure (plain language + server reason if actionable) and provides `"Retry"`. Focus moves to the error alert (`tabIndex={-1}`) or `"Retry"` button.
- **On success (no page reload):**
  1. Server returns the persisted activity entry (and email delivery receipt if outbound email).
  2. The entry inserts directly at the top of the Activity Timeline without reloading the page.
  3. The draft is cleared from `sessionStorage`, the composer resets to clean empty state, and a polite `role="status"` live region announces `"<Kind> logged"` (or `"Email sent to <recipient> and logged on this record"`).
  4. Focus moves cleanly to the newly inserted timeline item's container (`tabIndex={-1}`) OR back to the composer kind tablist (standardize: **move focus to the composer primary input/button for rapid multi-entry logging**, with a visible `"Jump to new entry"` link or announce `"Logged at top of timeline"` — wait: for screen-reader confirmation that the entry appeared, focusing the newly inserted timeline entry's heading/container `tabIndex={-1}` guarantees immediate verification, while `Shift+Tab` returns directly to the composer! Standardize on **focusing the newly inserted timeline entry (`tabIndex={-1}`)** and announcing `"<Kind> logged and added to timeline"`).

---

## 4. Pattern 4 — Case Conversation Thread (Support & Care)

Used in: **`/platform/support` Case Detail** (`CS-4`, `CS-6`, `CS-17`).

### 4.1 Customer-Visible vs Internal-Only Separation (Critical Safety Invariant)
Accidental disclosure of an internal staff note to a parent/district customer is a P0 trust failure. The thread and composer enforce **triple separation** (visual, structural, and screen-reader):

1. **Thread items:**
   - **Customer-visible reply (outbound or customer submission):** Standard card surface, solid `border-s-4` in primary/info token, globe/mail icon (`aria-hidden`), visible badge `"Visible to customer"` (plus delivery state: `Sent to <email> · <local time>` or `Delivery failed`), and `<li aria-label="Customer-visible reply from <Actor> at <time>">`.
   - **Internal staff note:** Distinct tinted neutral/warm-muted surface, dashed `border-s-4`, lock icon (`aria-hidden`), visible badge `"Internal note — staff only"`, and `<li aria-label="Internal staff note from <Actor> at <time>">`.
   - **Hand-off / System event:** Compact timeline row (`"Handed off to Finance · Refund request #RF-204"` or `"Status changed from Open to In progress by <Actor>"`), labelled `"Internal case event"`.
2. **Composer mode toggle:**
   - Default mode on opening a case: **Internal note** (fail-safe — a hurried paste + submit never emails a customer by accident).
   - Explicit two-tab / segmented toggle (`≥ 44 px` each): `"Internal note (staff only)"` vs `"Reply to customer (sends email)"`.
   - Switching to `"Reply to customer"` updates the composer border, shows a persistent recipient header (`"Will email: <requesterName> <<requesterEmail>> · Subject: Re: [CASE-1042] <subject>"`), changes the submit label to `"Review & send reply"`, and announces politely: `"Composer switched to customer reply. Messages sent here will be emailed to <requesterEmail>."`
3. **Mandatory Confirmation Before Any Customer-Facing Send (`prompt-antigravity.md:69`):**
   - Activating `"Review & send reply"` opens a compact modal confirmation dialog (`role="dialog"`, `aria-modal="true"`, `@aivo/overlay-kit` focus trap) displaying:
     - Exact recipient (`name <email>`) and case number;
     - Full preview of the reply body (and any attached references);
     - Whether the send also updates case status (e.g., `"Mark as Waiting on customer"` or `"Resolve & notify customer"`).
     - Two `≥ 44 px` buttons: `"Cancel"` (returns focus to composer textarea with draft intact) and `"Send email to customer"` (initial focus on `"Cancel"` or the dialog heading so an accidental double-Enter cannot fire the email!).
   - **Atomic persistence (`CS-17`):** Comment/reply insert and audit write commit in one transaction; if comms delivery fails after persistence or the transaction rolls back, the thread shows an explicit `"Delivery failed — retry send"` state (`role="alert"`) and never marks the reply as delivered.

---

## 5. Pattern 5 — Approval Step (Maker-Checker, Second Approver, Step-Up, Receipt)

Used in: **Finance** (coupon create/bulk, price campaign publish/revoke, refunds, order authorization), **Security / Trust** (access requests, tutor kill/restore, continuity transitions, platform config changes, export approvals), and **Content** (item/pack publish) (`SD-17`, `MK-4`, `BRIEF` §4 rule 5). Replaces all six existing approval dialogs (`ConfirmDialog`, `StepUpDialog`, `IntelConfirmDialog`, `TutorControlConfirm`, workforce `Approvals`, inline approvals).

### 5.1 Unified 4-Stage State Machine
Every approval flows through the exact same states in one shared `<ApprovalStep>` component:

1. **Review & Self-Approval Gate (Maker-Checker):**
   - Displays a structured **Impact summary** (what is changing, amount/percentage/seat count, target tenant/scope, drafter name + role + timestamp).
   - **If `currentOperator.id === draft.createdById` (drafter tries to approve their own):**
     - The Approve action is **never active** (`disabled` / omitted, replaced by a clear `role="status"` callout: `"You drafted this request. Another authorized reviewer in <Owning Team> must approve it."`).
     - Drafter still retains `"Withdraw draft"` / `"Edit draft"` (when draft status permits).
     - Server independently enforces `drafter !== approver` and returns `403 self_approval_forbidden`; if reached via stale UI, the error renders inline in `role="alert"`.
2. **Reason & Second-Approver Gate (Threshold Policy — Choice 6 adopted):**
   - Required **Reason / justification** textarea (`minLength` enforced, `aria-required="true"`, `aria-describedby` hint).
   - If the operation crosses an owner threshold (**every 100% discount code, every provisioning code batch, and every refund or code batch above USD 500**):
     - Shows an explicit **Two-person approval tracker**: `Step 1 of 2: First approval` → `Step 2 of 2: Second approval required`.
     - After the first reviewer approves, the record enters `pending_second_approval`, records reviewer #1 + reason + timestamp, disables approve for both the drafter AND reviewer #1 (`"You already gave first approval. A second reviewer must complete this approval."`), and notifies eligible reviewers.
     - Both `"Approve"` and `"Refuse"` require a reason; `"Refuse"` immediately closes the request with a receipt and notifies the drafter.
3. **Step-Up Authentication Handoff (Choice 2 adopted — Passkey / Security Key):**
   - If `stepUpUntil < now` (or scope mismatch), submitting `"Approve"` opens the shared step-up verification challenge (`role="dialog"`, `aria-modal="true"`, re-confirming via passkey / hardware security key in the console) **without unmounting or clearing the Approval Step form or reason**.
   - On successful step-up verification, the step-up modal closes, returns focus to the Approval Step confirmation button (or proceeds automatically with an explicit `"Verified — submitting approval…"` live announcement), and sends the mutation carrying:
     - Scoped step-up token;
     - Client-generated **Idempotency-Key** header (reused on retry of the same attempt);
     - The operator's reason.
4. **Durable Receipt State:**
   - Upon HTTP 200/201, the Approval Step transitions to the **Receipt view** (never a fleeting toast alone!):
     - Focus moves to `<h2 tabIndex={-1}>Approval recorded</h2>` (or `<h3 tabIndex={-1}>` inside dialog).
     - Displays: **Receipt ID** (with `≥ 44 px` copy button), **Action & Outcome**, **Approver(s) + Role**, **Localized timestamp + timezone**, **Audit status** (explicitly confirmed — never `"Audit confirmation is unavailable"` as in `MK-4`), and a direct link `"View in Activity Log"` + `"Done"` button (which returns focus to the triggering record control).

---

## 6. Pattern 6 — Forms & Pickers (`SD-8`)

Used in: **Coupons, Price campaigns, Pilots, Deployments, Providers, Support assignee/account, Deal setup, Status page incidents**.

### 6.1 Shared Field Contract (`packages/admin-ui`)
- Every input (`TextField`, `TextArea`, `SelectField`, `DateField`, `Checkbox`, `RadioGroup`) uses one shared primitive:
  - Visible `<label htmlFor={id}>` (never placeholder-only, fixing `CurriculumMappingsClient.tsx:145-149`).
  - Border contrast ≥ `3:1` (`#817D94` resting, `#1649AD` focus ring `3 px` + `3 px` offset, D1 error border + error icon on invalid).
  - Minimum height `44 px` (`min-h-11`), `16 px` font size (`text-base`).
  - Helper text and inline error message both linked via `aria-describedby={`${hintId} ${errorId}`}` with `aria-invalid={Boolean(error)}`.
  - On form submit with ≥ 1 invalid field: render an **Error Summary** (`role="alert"`, `tabIndex={-1}`) at the top of the form listing each invalid field as a clickable link jumping directly to that input, and move focus to the Error Summary (or first invalid field for single-field forms).
  - Never expose raw backend error codes (`"The request failed. Reload and retry."` in `MK-5`); map field-level `400/422` errors directly onto the offending field's `aria-describedby` error slot.
  - Replace raw JSON textareas (`DeploymentsClient.tsx:93-105`) with structured repeatable rows (`Add item` / `Remove item`, `≥ 44 px` buttons, focus moves to newly added row's first input on add and to previous row or `Add` button on remove).

### 6.2 Async Searchable Pickers (Operator, Tenant, Contact, Learner, Plan/Tier)
Replaces all free-text UUID inputs (`SupportClient.tsx:548`, `OrderHandoff.tsx:121`, `DeploymentsClient.tsx:93`).
- **WAI-ARIA APG Pattern:** *Editable Combobox with List Autocomplete* (`<input role="combobox" aria-autocomplete="list" aria-expanded={open} aria-controls={listboxId} aria-activedescendant={activeId}>` + `<ul role="listbox" id={listboxId}>` + `<li role="option" id={...} aria-selected={...}>`).
- **Keyboard model:**
  - Typing queries the server lookup endpoint (debounced `200 ms`, aborting stale in-flight requests so slow responses never overwrite newer results).
  - `ArrowDown` / `ArrowUp`: move `aria-activedescendant` through options (scrolling active option into view); `Home` / `End` jump to first/last option when listbox is open.
  - `Enter`: selects the active option, displays its human-readable label + disambiguating secondary info (e.g., `"Alex Rivera · Support · alex@aivo.internal"` or `"Oakridge USD · District"` — never a raw UUID alone), closes the listbox, and keeps focus on the combobox (or moves to the clear chip).
  - `Escape`: closes the listbox without changing the selected value; pressing `Escape` again when closed leaves the field untouched.
  - **Selected value clear:** Visible `"Clear <field>"` button (`≥ 44 × 44 px`) right beside the input (and `Backspace` removes the last chip in multi-select pickers, announcing `"Removed <label>"`).
- **Required states inside the listbox / status region:**
  - **Searching:** Polite `role="status"` announces `"Searching…"`; inline spinner shown inside listbox.
  - **Results found:** Announces `"<N> matches available, use arrow keys to choose"`.
  - **None found:** Renders a clear non-selectable message inside the popup (`"No <entities> matched '<query>'"`) plus a `≥ 44 px` `"Clear search"` button (and `"Create new contact"` link only where the workflow permits it, e.g., Sales lead contacts); polite status announces `"No matches found"`.
  - **Lookup failed:** Inline `role="alert"` `"Could not search <entities>. Try again."` with `"Retry"` button — never masquerades as `"None found"`.

---

## 7. Pattern 7 — Multi-Step Wizard (Provisioning, Pilot Setup, Exports, District Launch)

Used in: **`/platform/provision`** (`SJ-13`), **`/platform/exports`**, and **District Launch handoff**.

### 7.1 Step Progress, Back Without Loss & Resume
- **Stepper landmark:** `<nav aria-label="Wizard steps"><ol>` where each step shows number, label, and state (`Completed`, `Current` with `aria-current="step"`, `Upcoming`). Completed steps are clickable `<button>` elements (`≥ 44 px`) to jump backward directly; future steps remain non-interactive until prerequisites pass.
- **Heading focus on every transition:** Moving Next or Back moves focus directly to the new step's `<h2 tabIndex={-1}>Step N of M: <Step Title></h2>` and scrolls to top (`scroll-margin-block-start` applied).
- **Back without loss:** All entered values across every step remain in state (and `sessionStorage` draft keyed by `(operatorId, wizardKey)` for safe reload/resume). Going Back NEVER wipes later steps unless an upstream choice invalidates a downstream selection, in which case the wizard explicitly announces what was reset.
- **Resume:** Returning to a wizard with an in-progress draft renders a `role="status"` banner: `"You have an unfinished <wizard> draft from <local time>."` with `"Continue draft"` and `"Start fresh"` (`≥ 44 px` buttons).
- **Final Review step:** Summarizes every value with per-section `"Edit"` links (`≥ 44 px`) that jump straight to that step and return cleanly.

### 7.2 Partial Success Recovery (`SJ-13` — "Pilot created; invitation not sent")
When a multi-effect wizard write succeeds partially (e.g., tenant + entitlement created, but invitation email failed):
- **Never show a generic failure banner** ("Provisioning failed") and **never re-enable the primary "Create pilot" submit button** (preventing duplicate-email collision on retry).
- Render a **Structured Outcome Checklist** (`<h2 tabIndex={-1}>Pilot created — action needed</h2>`, focused immediately):
  - `✓` Organization & pilot entitlement created (with link `"Open pilot record"` → `/platform/pilots?record=<id>`).
  - `!` First-admin invitation email was not sent (plain-language reason, never `"atomically"` copy per `T5`).
- Provide an inline, idempotent **`Resend invitation`** button (`≥ 44 px`, backed by `identity-svc` resend route) right on the partial-success card.
  - Clicking `"Resend invitation"` updates that single checklist item in place (`Sending…` → `✓ Invitation sent to <masked-email> at <local time>` or `Failed again — Retry`) with polite `role="status"` announcement and focus kept on the result/retry control.

---

## 8. Pattern 8 — Lead & Deal Pipeline on D14 Board (`SJ-9`, `SJ-11`, `SD-11`)

Extends `admin-dashboards/interaction-spec.md` §11 (`Board`) for **Sales Leads** (`New → Contacted → Qualified → Pilot → Proposal → Won / Lost`) and **Deals** (`Draft → Quoted → Accepted → Finance Auth → Fulfilment → Active`), plus **District Deployments**.

### 8.1 View Switching & Toolbar
- Offers a `View` toggle (`Board` / `Table`, `≥ 44 px` buttons with `aria-pressed`) sharing the **exact same filter bar** (`Search` by name/org/email/ref, `Stage`, `Owner` picker, `Mine / Unassigned / All`, `Overdue only`, and pagination/cursor controls — fixing `SJ-9`).
- At `≤ 834 px` (or `200% zoom`), the Board automatically switches to single-column **Stage Tabs + Card Stack** (or Table view) with zero horizontal page scroll; users can still move any card to any allowed stage via its stage-move control.

### 8.2 Keyboard Stage Moves (Zero Drag-Only Actions)
Pointer drag-and-drop is an optional enhancement; keyboard and touch users have **two first-class, equal-speed paths**:
1. **Card Action Menu ("Move stage"):** Every card includes a `≥ 44 px` `"Move stage"` button opening a menu/dialog listing only valid destination stages (with disallowed stages either omitted or disabled with reason, e.g., `"Requires Finance authorization"`).
2. **Board Keyboard Lift-and-Move:** Focusing a card's drag handle (`role="button"`, `aria-roledescription="stage move handle"`, `aria-describedby` explaining keys) and pressing `Space` or `Enter` enters move mode:
   - Announces politely: `"Picked up <Lead/Deal title> from <Current stage>. Use Left and Right arrow keys to choose a stage, Enter to confirm, Escape to cancel."`
   - `ArrowRight` / `ArrowLeft` (visual direction; flipped in RTL) steps across valid target columns, highlighting the column with a high-contrast `3 px` border and announcing `"Target stage: <Stage name> (<N> items)"`.
   - `Enter` confirms the move (opening the transition modal if a reason or setup fields are required); `Escape` cancels and returns focus to the card's handle in its original column with announcement `"Move cancelled"`.

### 8.3 Stage-Transition Reason & Required Fields
- **Forward moves requiring data** (e.g., Lead → `Deal` opens Deal Setup form for contracting org, payer, recipients, deal kind per `SJ-11`; Quote → `Issued` requires step-up + confirmation): opens modal before committing; cancelling leaves the card in its original column.
- **Loss / Reopen / Cancel moves** (e.g., any stage → `Lost`, `Lost` → `Reopen`, Order → `Cancelled`): requires a structured **Reason** (predefined reason category + required note) via modal.
- **Post-move focus:** After the server confirms the move (updating column counts and writing the audit entry), focus moves to the moved card in its **new column** and announces `"Moved <Title> to <New stage>"`. On server refusal (e.g., invalid transition or role restriction), the card snaps back, `role="alert"` explains why, and focus returns to the card's move trigger.
- **Overdue / SLA indicator (`SJ-10`):** Cards past SLA display a clock icon + text `"Overdue · 2d"` (never a red dot alone).

---

## 9. Pattern 9 — Permission-Denied & Read-Only States (`SD-9`, `T13`)

### 9.1 Auth & Authorization Outcome Matrix
| Condition | HTTP Status | URL Behaviour | Rendered Experience | Focus Target |
| --- | --- | --- | --- | --- |
| Unauthenticated (no/expired session) | `307` redirect | Redirects to `/login?next=<safePath>` | Unified Staff Sign-In (§10) | Page top / email input |
| Authenticated, MFA pending | `307` redirect | Redirects to `/login/mfa` | Staff MFA Challenge (§10) | MFA code input |
| Authenticated, **console forbidden for role or narrowed session** (`T13`) | **`403`** (real HTTP 403 on direct load, pre-streaming) | **Stays on requested URL** (no redirect to `/platform`) | `<DeniedState />` inside `PlatformShell` (role-filtered sidebar & topbar remain intact and usable) | `<h1 tabIndex={-1}>Access denied</h1>` |
| Authenticated, **authorized console, unauthorized specific record or cross-tenant ID** | `403` (or `404` where non-disclosure applies, e.g., cross-tenant case deep link) | Stays on URL | Inline `DeniedState` / `NotFoundState` inside the page (never redirects home) | State `<h1>` / `<h2>` (`tabIndex={-1}`) |
| Authenticated, **action refused by service** (e.g., step-up expired, role narrowed mid-session, `OPS-5` suspended) | `401` / `403` | Stays on page | Suspended → immediate sign-out + `/login?reason=session_ended`; action refusal → inline `role="alert"` keeping form context | Error alert / retry control |

### 9.2 In-Place Denied State Details (`T13` / `SD-9`)
- Implemented in Phase 0 (`DeniedState.tsx`, `app/forbidden.tsx`, `app/platform/forbidden.tsx`, pre-stream gate in `app/platform/layout.tsx` + `requireConsole()` defense-in-depth).
- **Copy contract:** Plain-language heading (`"Access denied"`), subtitle stating the role cannot open this page, body naming who can grant access (`"contact platform security"` / owning administrator — never exposing raw permission strings or internal service names), and a `≥ 44 px` `"Back to overview"` link (`/platform`).
- **Focus:** `useEffect` moves focus synchronously on mount to `<h1 tabIndex={-1}>` so keyboard and screen-reader users immediately hear `"Access denied, heading level 1"` instead of landing silently on the home page.
- **No leakage:** Forbidden console data is NEVER fetched before the gate runs; `PlatformShell` renders only the operator's own authorized nav links.

### 9.3 Read-Only State (`RO`)
- When `canSee(role, navKey)` is true and `mayManage(session, navKey)` is false (e.g., `engineering` across ops consoles, `sales` on billing/coupons, `finance` on tenants):
  - `PageHeader` displays a persistent neutral `Read-only` pill (lock/eye icon + text, ≥ `4.5:1` contrast) with `aria-describedby` or adjacent helper copy explaining `"You can view this console; <Owning team> manages changes."`
  - Mutating controls (Create, Edit, Delete, Run now, Toggle) are **omitted** server/client-side rather than rendered as confusing disabled buttons — EXCEPT where a workflow explicitly explains a policy constraint (such as self-approval in Pattern 5 or opted-out email in Pattern 3).
  - Read-only views never omit read-only navigation, filters, search, or authorized detail links.

---

## 10. Pattern 10 — Staff Sign-In, Cloudflare Access Gate & Step-Up (Choice 2 Adopted)

Used in: **`/login`**, **`/login/mfa`**, and **in-console step-up** (`OPS-4`, `OPS-13`, `AU-7`, `DECISIONS.md` D18 Choice 2).

### 10.1 One Sign-In Frame, Cloudflare Access Outer Gate, One Console
- **Choice 1 & Choice 2 adopted (2026-12-14):** Okta is dropped and its sign-in path/settings are retired; the unused V2 monochrome sign-in branch (`ControlBrand.tsx`, `ControlLogin.module.css`) is removed. **Cloudflare Access** (backed by the company email directory, one-time email codes off, MFA required at the identity source, session ≤ 8 hours) is the outer staff gate (`middleware.ts:115-124`).
- **Cloudflare identity binding (`OPS-13`):** The verified Cloudflare Access email (`x-aivo-cf-access-email`) must match the console session identity; a mismatch refuses access fail-closed with a non-disclosing alert and redirects to re-authenticate rather than mixing identities.
- **One console:** Every authenticated staff member lands directly in `PlatformShell` at `/platform` (or the validated same-origin `next` `/platform/*` path) with one of the nine role families and full effective permissions.
- **Multi-role switcher (when `R4` lands):** Staff holding more than one assignment land in their primary assignment and can switch active role via the topbar operator menu (`aria-haspopup="menu"`, `≥ 44 px`), which confirms the switch, re-renders the role-filtered sidebar, and announces `"Active role switched to <Role>"`.

### 10.2 Form, Error, Passkey/Security-Key Step-Up & MFA Interaction Rules
- **Console Sign-In (Email & Password / Local & Recovery):**
  - Standard `<input type="email" autocomplete="username">` and `<input type="password" autocomplete="current-password">` with a `≥ 44 × 44 px` `"Show password"` toggle (`aria-pressed`, `aria-controls`).
  - Failed login shows a single non-disclosing `role="alert"` (`"Check your email and password and try again."` or lockout countdown), preserves the email value, clears only the password, and moves focus to the alert.
- **Privileged Action Step-Up (Passkey / Security Key — Choice 2):**
  - Privileged writes (money writes, pilot creation, config/access changes, impersonation) re-confirm in-console via **WebAuthn passkey or hardware security key** inside the shared `StepUpDialog` (`role="dialog"`, `aria-modal="true"`), keeping any underlying form/approval draft intact.
  - Shows clear prompts during browser WebAuthn ceremony (`"Touch your security key or complete passkey verification…"`), explicit cancellation/timeout recovery (`"Verification cancelled — try again"`, `≥ 44 px`), and a `"Use recovery/TOTP fallback"` path only where policy permits.
- **MFA Challenge (`/login/mfa`):**
  - Single 6-digit code input (`inputMode="numeric"`, `autocomplete="one-time-code"`, `maxLength={6}`, `min-h-11`, `text-base`) — never six fragmented single-char inputs that break paste and screen-reader cursor navigation.
  - Explicit `"Use a recovery code instead"` toggle button (`≥ 44 px`) switching the label/hint/format cleanly and announcing the switch.
  - Failed verification renders inline `role="alert"` bound via `aria-describedby` without losing the active challenge, keeps focus on the code input, and surfaces lockout/rate-limit timers clearly.
- **Session Expiry (≤ 8h) & Revocation / Suspension (`OPS-5`):**
  - When a staff member is suspended, their role changes, or the 8-hour Cloudflare/console session expires, the BFF refuses subsequent requests within the bounded revocation window (`T10`), clears the console cookie, and redirects to `/login?reason=session_ended` where a clear `role="status"` notice explains `"Your session ended. Sign in again or contact platform security."`

---

## 11. Accessibility Verification Plan (`prompt-antigravity.md` Phase A #3)

Every pattern above must pass all five automated and manual verification gates in Phase B before its screen is marked complete.

### 11.1 Keyboard-Only Pass (No Mouse / Trackpad)
Run across every new component in Chromium Playwright (`e2e/tests/plane/`) and manually before sign-off:

| Pattern | Required Keyboard-Only Proof |
| --- | --- |
| **1. Record detail** | Skip link → header actions → tabs (`ArrowLeft`/`ArrowRight`/`Home`/`End`) → inline edit → modal open/Esc close returns focus to trigger → `"Load older activity"` moves focus to first newly loaded item → stale/409 banner reachable and actionable without losing draft |
| **2. Activity timeline** | Filter controls reachable by `Tab`; Apply/Clear keeps focus on filter bar; `"Technical details"` disclosure toggles via `Enter`/`Space`; every timestamp is a real `<time>` element |
| **3. Compose & log** | Kind tabs via arrows; required-field error summary focuses first invalid field; `Tab` reaches Discard draft; submit moves focus to newly added timeline entry without reload; Retry works on simulated 500 without losing draft |
| **4. Case thread** | Default mode is Internal note; switching to Customer reply updates submit label; `"Review & send reply"` opens modal with focus on Cancel/heading (never Send); `Esc` cancels back to composer with draft intact; explicit Tab + Enter on `"Send email to customer"` sends |
| **5. Approval step** | Drafter cannot focus/activate Approve; Reason required; Step-up modal traps focus, preserves Reason on return, and returns to Approval; Receipt focuses heading and exposes keyboard-accessible Copy ID + View in Activity Log |
| **6. Forms & pickers** | Combobox typing + `ArrowDown`/`ArrowUp`/`Enter`/`Esc` selects option; `"None found"` + `"Clear search"` reachable; Clear button removes selection; repeatable structured rows add/remove with deterministic focus |
| **7. Multi-step wizard** | Stepper completed steps clickable via `Enter`; Next/Back moves focus to new step heading (`tabIndex={-1}`); Back preserves inputs; partial-success `"Resend invitation"` updates checklist in place |
| **8. Lead & deal pipeline** | Card `"Move stage"` menu AND `Space`-lift + `ArrowRight`/`ArrowLeft` + `Enter` / `Esc` move cards without mouse; reason modal traps focus; confirmed move focuses card in new column |
| **9. Denied & read-only** | Direct load of forbidden route focuses `<h1>Access denied</h1>` with HTTP 403; `Tab` reaches `"Back to overview"` and sidebar links; read-only console has zero dead mutating controls |
| **10. Sign-in & MFA** | Full Tab path through SSO button, email, password, Show password toggle, submit; MFA single input supports paste (`one-time-code`) and keyboard toggle to recovery code; error alert focuses cleanly |

### 11.2 Screen Reader Pass (NVDA + Firefox, VoiceOver + Safari, JAWS + Chrome)
For each pattern, verify:
- **Landmarks & headings:** Single `<h1>` per page, strictly hierarchical `<h2>`/`<h3>` (no skipped levels), named `<nav>` landmarks (`Primary navigation`, `Breadcrumb`, `Wizard steps`).
- **Distinction in Case Thread (Pattern 4):** Screen reader announces `"Customer-visible reply from …"` vs `"Internal staff note from …"` on every list item AND announces mode switch when toggling the composer to Customer reply.
- **Live regions (zero spam, zero silence):**
  - Use `role="status"` (`aria-live="polite"`) for non-blocking updates: filter counts, draft restored, entry logged, load more count, stage moved, receipt copied, combobox match counts (debounced `250 ms`).
  - Use `role="alert"` (`aria-live="assertive"`) ONLY for hard errors, validation summaries, 409 conflicts, send/delivery failures, and session revocation.
- **No nested interactives & no ARIA misuse:** Zero `<button>` inside `role="option"` or `<a>`, every `role="dialog"` has `aria-modal="true"` + `aria-labelledby`, every `<table>` `<th>` has `scope`.

### 11.3 Contrast Audit (Automated `axe-core` + Token Check)
- **Automated Playwright check:** Run `@axe-core/playwright` (`wcag2a`, `wcag2aa`, `wcag21aa`, `wcag22aa` tags) on every pattern in both default light surface and `forced-colors: active`. Zero `critical` or `serious` violations allowed.
- **Explicit D18 contrast floors (pinned by unit + browser tests):**
  - Form field borders, checkboxes, radios, switches: **≥ 3.0:1** against adjacent surface (`SD-8`; target `#817D94` on `#FFFFFF` = `4.02:1`).
  - Role chips (all 9 roles): **≥ 4.5:1** text contrast (target neutral chip + ink text ≥ `7.0:1`, closing `SD-5`).
  - Focus ring (`:focus-visible`): **≥ 3.0:1** (`#1649AD` 3 px solid + 3 px offset = `8.5:1` on white, `SD-15`).
  - Status pills, overdue badges, and customer-vs-internal thread markers: **≥ 4.5:1** text + **≥ 3.0:1** icon/border contrast, paired with non-colour cue.

### 11.4 Target Size Audit (`≥ 44 × 44 CSS px` — `SD-7`)
- Automated Playwright check across all 10 patterns at `1440 px`, `834 px`, and `390 px`: query all visible `button, a[href], input:not([type="hidden"]), select, textarea, [role="button"], [role="tab"], [role="option"], [role="menuitem"], [role="switch"], [role="checkbox"]` inside `<main>` and open dialogs.
- Assert `boundingBox.height >= 44` (and `boundingBox.width >= 44` for icon-only controls) — matching the shared primitive floor (`min-h-11` on `BUTTON_BASE` and all form controls). Inline prose links inside paragraph text are the sole WCAG 2.5.8 exception.

### 11.5 Arabic (`ar`, `dir="rtl"`) Mirroring Pass
Run an automated Playwright RTL suite (`locale: "ar"`, `<html dir="rtl" lang="ar">`) at `1440 px` and `390 px` across all 10 patterns asserting:
1. **Zero horizontal overflow:** `document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1`.
2. **Shell & drawer anchoring:** Sidebar/rail sits on the right (`rect.right === viewport.width`); mobile drawer opens from the right edge; Close button sits on the left (`inline-end`).
3. **Directional flow:** Breadcrumb chevrons, back arrows, stepper connectors, and board stage-progression arrows mirror (`scaleX(-1)`); non-directional icons (check, lock, bell, warning, clock, search) stay unmirrored.
4. **Logical layout parity:** Record Detail facts rail sits on the left (`inline-end`); Case Thread `border-s-4` accent sits on the right (`inline-start`); Combobox dropdown aligns to `inline-start` without clipping off the left viewport edge; Form labels and error messages right-align cleanly (`text-start`); Board `ArrowLeft` moves to the next stage (visually leftward) and `ArrowRight` moves to the previous stage.
5. **Static guardrail (Phase B):** Ratchet check ensuring zero physical directional utilities (`ml-*`, `mr-*`, `pl-*`, `pr-*`, `left-*`, `right-*`, `text-left`, `text-right`, `border-l-*`, `border-r-*`) remain in new or migrated `apps/platform-admin` and `packages/admin-ui` files (`SD-15`).
